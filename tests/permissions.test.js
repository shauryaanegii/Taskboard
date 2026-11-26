// Runs supabase/schema.sql in an in-memory Postgres and checks every role.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const ids = {
  owner: '00000000-0000-0000-0000-000000000001',
  member: '00000000-0000-0000-0000-000000000002',
  viewer: '00000000-0000-0000-0000-000000000003',
  outsider: '00000000-0000-0000-0000-000000000004',
};
let board, list, card;

/** Run one statement the way the API would for a signed-in user (or "anon"). */
async function as(who, sql, params = []) {
  await db.query(`select set_config('test.uid', $1, false)`, [ids[who] ?? '']);
  await db.exec(`set role ${who === 'anon' ? 'anon' : 'authenticated'}`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role');
  }
}
const count = async (who, table) => (await as(who, `select * from public.${table}`)).rows.length;

before(async () => {
  // A minimal stand-in for the parts Supabase provides.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  const schema = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  await db.exec(schema);
  await db.exec(schema); // must be safe to run twice
  for (const [name, id] of Object.entries(ids)) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${name}@example.com`]);
  }
  board = (await as('owner', `select public.create_board('Launch') as id`)).rows[0].id;
  await as('owner', `select public.add_member($1, ' Member@Example.com ', 'member')`, [board]);
  await as('owner', `select public.add_member($1, 'viewer@example.com', 'viewer')`, [board]);
  list = (await as('owner', 'select id from public.lists order by position')).rows[0].id;
  card = (await as('member',
    `insert into public.cards (board_id, list_id, title, position) values ($1, $2, 'First', 1024) returning id`,
    [board, list])).rows[0].id;
});

test('new boards get three lists', async () => {
  assert.equal(await count('owner', 'lists'), 3);
});

test('all board people can read, outsiders see nothing', async () => {
  for (const who of ['owner', 'member', 'viewer']) assert.equal(await count(who, 'cards'), 1, who);
  for (const table of ['boards', 'board_members', 'lists', 'cards']) {
    assert.equal(await count('outsider', table), 0, table);
  }
  assert.equal(await count('outsider', 'profiles'), 1, 'only their own profile');
});

test('signed-out visitors cannot read or create anything', async () => {
  await assert.rejects(as('anon', 'select * from public.cards'), /permission denied/);
  await assert.rejects(as('anon', `select public.create_board('x')`), /permission denied/);
  assert.equal((await as('anon', 'select public.ping() as ok')).rows[0].ok, 1);
});

test('viewers and outsiders cannot write', async () => {
  for (const who of ['viewer', 'outsider']) {
    await assert.rejects(as(who,
      `insert into public.cards (board_id, list_id, title, position) values ($1, $2, 'no', 1)`,
      [board, list]), /row-level security/);
    await assert.rejects(as(who,
      `insert into public.lists (board_id, title, position) values ($1, 'no', 1)`, [board]), /row-level security/);
    for (const sql of [
      `update public.cards set title = 'hacked'`, 'delete from public.cards',
      `update public.lists set title = 'hacked'`, 'delete from public.lists',
      `update public.boards set title = 'hacked'`, 'delete from public.boards',
    ]) {
      assert.equal((await as(who, sql)).affectedRows, 0, `${who}: ${sql}`);
    }
  }
});

test('members edit content but cannot manage the board or people', async () => {
  assert.equal((await as('member', `update public.cards set title = 'Edited' where id = $1`, [card])).affectedRows, 1);
  assert.equal((await as('member', `update public.boards set title = 'no'`)).affectedRows, 0);
  assert.equal((await as('member', 'delete from public.boards')).affectedRows, 0);
  await assert.rejects(as('member', `select public.add_member($1, 'outsider@example.com', 'member')`, [board]), /Only the board owner/);
  await assert.rejects(as('member', `select public.set_member_role($1, $2, 'member')`, [board, ids.viewer]), /Only the board owner/);
  await assert.rejects(as('member', `select public.remove_member($1, $2)`, [board, ids.viewer]), /Only the board owner/);
});

test('nobody can raise their own access directly', async () => {
  for (const who of ['viewer', 'member']) {
    await assert.rejects(as(who, `update public.board_members set role = 'owner'`), /permission denied/);
  }
  await assert.rejects(as('outsider',
    `insert into public.board_members values ($1, $2, 'owner')`, [board, ids.outsider]), /permission denied/);
  await assert.rejects(as('owner', `update public.boards set owner_id = $1`, [ids.member]), /permission denied/);
});

test('the owner cannot be removed or demoted, and no second owner can be made', async () => {
  await assert.rejects(as('owner', `select public.remove_member($1, $2)`, [board, ids.owner]), /cannot be removed/);
  await assert.rejects(as('owner', `select public.set_member_role($1, $2, 'viewer')`, [board, ids.owner]), /cannot be changed/);
  await assert.rejects(as('owner', `select public.set_member_role($1, $2, 'owner')`, [board, ids.member]), /member or viewer/);
});

test('cards cannot be pushed into another board', async () => {
  const other = (await as('outsider', `select public.create_board('Mine') as id`)).rows[0].id;
  const otherList = (await as('outsider', 'select id from public.lists where board_id = $1', [other])).rows[0].id;
  await assert.rejects(as('member', 'update public.cards set list_id = $1 where id = $2', [otherList, card]), /foreign key/);
  await assert.rejects(as('member', 'update public.cards set board_id = $1', [other]), /permission denied/);
});

test('role changes apply immediately, and people can leave', async () => {
  await as('owner', `select public.set_member_role($1, $2, 'viewer')`, [board, ids.member]);
  assert.equal((await as('member', `update public.cards set title = 'no'`)).affectedRows, 0);
  await as('member', `select public.remove_member($1, $2)`, [board, ids.member]);
  assert.equal(await count('member', 'cards'), 0);
});

test('only the owner can delete the board, which removes its content', async () => {
  assert.equal((await as('owner', 'delete from public.boards where id = $1', [board])).affectedRows, 1);
  assert.equal((await db.query('select * from public.cards where board_id = $1', [board])).rows.length, 0);
});
