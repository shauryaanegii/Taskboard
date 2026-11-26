-- Taskboard database. Paste this whole file into the Supabase SQL Editor and press Run.
-- It is safe to run more than once.

-- ---------- Tables ----------

create table if not exists public.profiles (
  id    uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name  text not null
);

create table if not exists public.boards (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(btrim(title)) between 1 and 100),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  role     text not null check (role in ('owner', 'member', 'viewer')),
  primary key (board_id, user_id)
);

create table if not exists public.lists (
  id         uuid primary key default gen_random_uuid(),
  board_id   uuid not null references public.boards (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 100),
  position   double precision not null,
  created_at timestamptz not null default now(),
  unique (id, board_id)
);

create table if not exists public.cards (
  id          uuid primary key default gen_random_uuid(),
  board_id    uuid not null,
  list_id     uuid not null,
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  due_date    date,
  position    double precision not null,
  created_at  timestamptz not null default now(),
  -- A card can only sit in a list that belongs to the same board.
  foreign key (list_id, board_id) references public.lists (id, board_id) on delete cascade
);

create index if not exists board_members_user_idx on public.board_members (user_id);
create index if not exists lists_board_idx on public.lists (board_id);
create index if not exists cards_board_idx on public.cards (board_id);
create index if not exists cards_list_idx on public.cards (list_id);

-- ---------- Create a profile for every new account ----------

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name)
  values (
    new.id,
    lower(new.email),
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)), 60)
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts that were created before this script ran.
insert into public.profiles (id, email, name)
select id, lower(email), split_part(email, '@', 1) from auth.users where email is not null
on conflict (id) do nothing;

-- ---------- Role helpers ----------
-- "security definer" lets these read board_members without the policies calling themselves.

create or replace function public.board_role(p_board uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.board_members
  where board_id = p_board and user_id = (select auth.uid())
$$;

create or replace function public.shares_board(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.board_members mine
    join public.board_members theirs using (board_id)
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user
  )
$$;

-- ---------- Actions that need extra checks ----------

create or replace function public.create_board(p_title text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_board uuid;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;

  insert into public.boards (title, owner_id) values (btrim(p_title), v_user) returning id into v_board;
  insert into public.board_members (board_id, user_id, role) values (v_board, v_user, 'owner');
  insert into public.lists (board_id, title, position)
  values (v_board, 'To do', 1024), (v_board, 'In progress', 2048), (v_board, 'Done', 3072);
  return v_board;
end $$;

create or replace function public.add_member(p_board uuid, p_email text, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  if public.board_role(p_board) is distinct from 'owner' then
    raise exception 'Only the board owner can manage members.';
  end if;
  if p_role is null or p_role not in ('member', 'viewer') then
    raise exception 'Role must be member or viewer.';
  end if;
  select id into v_user from public.profiles where email = lower(btrim(p_email));
  if v_user is null then
    raise exception 'No account uses that email. Ask them to sign up first.';
  end if;
  insert into public.board_members (board_id, user_id, role) values (p_board, v_user, p_role)
  on conflict (board_id, user_id) do nothing;
  if not found then raise exception 'That person is already on this board.'; end if;
end $$;

create or replace function public.set_member_role(p_board uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.board_role(p_board) is distinct from 'owner' then
    raise exception 'Only the board owner can manage members.';
  end if;
  if p_role is null or p_role not in ('member', 'viewer') then
    raise exception 'Role must be member or viewer.';
  end if;
  update public.board_members set role = p_role
  where board_id = p_board and user_id = p_user and role <> 'owner';
  if not found then raise exception 'That role cannot be changed.'; end if;
end $$;

-- The owner can remove anyone else. Members and viewers can remove themselves.
create or replace function public.remove_member(p_board uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.board_role(p_board) is distinct from 'owner' and p_user is distinct from auth.uid() then
    raise exception 'Only the board owner can manage members.';
  end if;
  delete from public.board_members
  where board_id = p_board and user_id = p_user and role <> 'owner';
  if not found then raise exception 'That person cannot be removed.'; end if;
end $$;

-- Used only by the optional keep-alive job. Reads no data.
create or replace function public.ping()
returns int language sql stable set search_path = '' as $$ select 1 $$;

-- ---------- Row Level Security: the real enforcement of roles ----------

alter table public.profiles      enable row level security;
alter table public.boards        enable row level security;
alter table public.board_members enable row level security;
alter table public.lists         enable row level security;
alter table public.cards         enable row level security;

drop policy if exists "read own and teammates" on public.profiles;
create policy "read own and teammates" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_board(id));

drop policy if exists "board people can read" on public.boards;
create policy "board people can read" on public.boards for select to authenticated
  using (public.board_role(id) is not null);
drop policy if exists "owner can rename" on public.boards;
create policy "owner can rename" on public.boards for update to authenticated
  using (public.board_role(id) = 'owner') with check (public.board_role(id) = 'owner');
drop policy if exists "owner can delete" on public.boards;
create policy "owner can delete" on public.boards for delete to authenticated
  using (public.board_role(id) = 'owner');

drop policy if exists "board people can read" on public.board_members;
create policy "board people can read" on public.board_members for select to authenticated
  using (public.board_role(board_id) is not null);

drop policy if exists "board people can read" on public.lists;
create policy "board people can read" on public.lists for select to authenticated
  using (public.board_role(board_id) is not null);
drop policy if exists "editors can add" on public.lists;
create policy "editors can add" on public.lists for insert to authenticated
  with check (public.board_role(board_id) in ('owner', 'member'));
drop policy if exists "editors can change" on public.lists;
create policy "editors can change" on public.lists for update to authenticated
  using (public.board_role(board_id) in ('owner', 'member'))
  with check (public.board_role(board_id) in ('owner', 'member'));
drop policy if exists "editors can delete" on public.lists;
create policy "editors can delete" on public.lists for delete to authenticated
  using (public.board_role(board_id) in ('owner', 'member'));

drop policy if exists "board people can read" on public.cards;
create policy "board people can read" on public.cards for select to authenticated
  using (public.board_role(board_id) is not null);
drop policy if exists "editors can add" on public.cards;
create policy "editors can add" on public.cards for insert to authenticated
  with check (public.board_role(board_id) in ('owner', 'member'));
drop policy if exists "editors can change" on public.cards;
create policy "editors can change" on public.cards for update to authenticated
  using (public.board_role(board_id) in ('owner', 'member'))
  with check (public.board_role(board_id) in ('owner', 'member'));
drop policy if exists "editors can delete" on public.cards;
create policy "editors can delete" on public.cards for delete to authenticated
  using (public.board_role(board_id) in ('owner', 'member'));

-- ---------- Grants: what the web app is allowed to call at all ----------

revoke all on public.profiles, public.boards, public.board_members, public.lists, public.cards
  from anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.boards, public.board_members, public.lists, public.cards to authenticated;
grant update (title) on public.boards to authenticated;
grant delete on public.boards, public.lists, public.cards to authenticated;
grant insert (board_id, title, position) on public.lists to authenticated;
grant update (title, position) on public.lists to authenticated;
grant insert (board_id, list_id, title, description, due_date, position) on public.cards to authenticated;
grant update (list_id, title, description, due_date, position) on public.cards to authenticated;

revoke execute on function
  public.handle_new_user(),
  public.board_role(uuid),
  public.shares_board(uuid),
  public.create_board(text),
  public.add_member(uuid, text, text),
  public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid),
  public.ping()
from public, anon, authenticated;

grant execute on function
  public.board_role(uuid),
  public.shares_board(uuid),
  public.create_board(text),
  public.add_member(uuid, text, text),
  public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid)
to authenticated;

grant execute on function public.ping() to anon, authenticated;

-- Tell the API to pick up the new tables immediately.
notify pgrst, 'reload schema';
