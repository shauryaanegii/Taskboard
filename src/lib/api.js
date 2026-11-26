// Every database call lives here. Permissions are enforced by the database
// (see supabase/schema.sql); the UI only hides controls a role cannot use.
import { supabase } from './supabase.js';

async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// Row Level Security makes a forbidden update or delete match zero rows
// without raising an error, so check that something really changed.
async function runChange(query) {
  const rows = await run(query.select('id'));
  if (!rows.length) {
    throw new Error('Nothing was saved. The item was removed or your access changed.');
  }
}

export async function listBoards(userId) {
  const rows = await run(
    supabase.from('board_members').select('role, boards (id, title, created_at)').eq('user_id', userId),
  );
  return rows
    .map((row) => ({ ...row.boards, role: row.role }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Returns null when the board does not exist or this user cannot see it. */
export async function loadBoard(boardId, userId) {
  if (!/^[0-9a-f-]{36}$/i.test(boardId)) return null;
  const [board, members, lists, cards] = await Promise.all([
    run(supabase.from('boards').select('id, title').eq('id', boardId).maybeSingle()),
    run(supabase.from('board_members').select('user_id, role, profiles (name, email)').eq('board_id', boardId)),
    run(supabase.from('lists').select('id, title, position').eq('board_id', boardId).order('position').order('id')),
    run(
      supabase
        .from('cards')
        .select('id, list_id, title, description, due_date, position')
        .eq('board_id', boardId)
        .order('position')
        .order('id'),
    ),
  ]);
  const role = members.find((m) => m.user_id === userId)?.role;
  if (!board || !role) return null;
  return {
    board,
    role,
    members,
    lists: lists.map((list) => ({ ...list, cards: cards.filter((c) => c.list_id === list.id) })),
  };
}

export const createBoard = (title) => run(supabase.rpc('create_board', { p_title: title }));
export const renameBoard = (id, title) => runChange(supabase.from('boards').update({ title }).eq('id', id));
export const deleteBoard = (id) => runChange(supabase.from('boards').delete().eq('id', id));

export const addList = (boardId, title, position) =>
  run(supabase.from('lists').insert({ board_id: boardId, title, position }).select('id, title, position').single());
export const updateList = (id, changes) => runChange(supabase.from('lists').update(changes).eq('id', id));
export const deleteList = (id) => runChange(supabase.from('lists').delete().eq('id', id));

export const addCard = (boardId, listId, title, position) =>
  run(
    supabase
      .from('cards')
      .insert({ board_id: boardId, list_id: listId, title, position })
      .select('id, list_id, title, description, due_date, position')
      .single(),
  );
export const updateCard = (id, changes) => runChange(supabase.from('cards').update(changes).eq('id', id));
export const deleteCard = (id) => runChange(supabase.from('cards').delete().eq('id', id));

export const addMember = (boardId, email, role) =>
  run(supabase.rpc('add_member', { p_board: boardId, p_email: email, p_role: role }));
export const setMemberRole = (boardId, userId, role) =>
  run(supabase.rpc('set_member_role', { p_board: boardId, p_user: userId, p_role: role }));
export const removeMember = (boardId, userId) =>
  run(supabase.rpc('remove_member', { p_board: boardId, p_user: userId }));
