import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import * as api from '../lib/api.js';
import { applyChanges, findListId, moveCard, planSave } from '../lib/board.js';
import { collisionFor, keyboardMoves } from '../lib/dragging.js';
import { positionAtEnd } from '../lib/positions.js';
import AddForm from './AddForm.jsx';
import { CardFace } from './CardItem.jsx';
import CardModal from './CardModal.jsx';
import EditableTitle from './EditableTitle.jsx';
import ListColumn from './ListColumn.jsx';
import MembersModal from './MembersModal.jsx';

const REFRESH_MS = 8000;

export default function BoardView({ boardId, userId }) {
  const [data, setData] = useState(undefined); // undefined = loading, null = no access
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(0);
  const [openCardId, setOpenCardId] = useState(null);
  const [showMembers, setShowMembers] = useState(false);
  const [drag, setDrag] = useState(null); // { cardId, lists } while dragging

  // Refs let background refreshes avoid overwriting newer local changes.
  const version = useRef(0);
  const pending = useRef(0);
  const dragging = useRef(false);
  const queue = useRef(Promise.resolve());
  const listsRef = useRef([]);

  const refresh = useCallback(async () => {
    if (pending.current || dragging.current) return;
    const startedAt = version.current;
    try {
      const next = await api.loadBoard(boardId, userId);
      if (startedAt !== version.current || pending.current || dragging.current) return;
      setData(next);
    } catch (failure) {
      setError(`Could not load the board: ${failure.message}`);
    }
  }, [boardId, userId]);

  // Pick up teammates' changes: on open, every few seconds, and on returning to the tab.
  useEffect(() => {
    refresh();
    const tick = () => document.visibilityState === 'visible' && refresh();
    const timer = setInterval(tick, REFRESH_MS);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, [refresh]);

  /** Show a change at once, save it, then re-read the database. Saves run in order. */
  function mutate(request, optimistic) {
    version.current += 1;
    pending.current += 1;
    setSaving(pending.current);
    setError('');
    if (optimistic) setData((current) => current && optimistic(current));

    const result = queue.current.then(request).then(
      () => true,
      (failure) => {
        setError(failure.message);
        return false;
      },
    );
    queue.current = result.then(async () => {
      pending.current -= 1;
      setSaving(pending.current);
      await refresh();
    });
    return result;
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // A short press-and-hold lets people still scroll the board by swiping.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardMoves(listsRef),
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );

  if (data === undefined) {
    return <main className="page">{error ? <p className="error" role="alert">{error}</p> : <p>Loading…</p>}</main>;
  }
  if (data === null) {
    return (
      <main className="page">
        <h1>Board not available</h1>
        <p>It does not exist, or you no longer have access.</p>
        <p><a href="#/">Back to your boards</a></p>
      </main>
    );
  }

  const { board, role, members } = data;
  const lists = drag?.lists ?? data.lists;
  listsRef.current = lists;
  const canEdit = role !== 'viewer';
  const isOwner = role === 'owner';
  const allCards = lists.flatMap((l) => l.cards);
  const openCard = allCards.find((c) => c.id === openCardId);
  const activeCard = drag && allCards.find((c) => c.id === drag.cardId);

  function endDrag() {
    dragging.current = false;
    setDrag(null);
  }

  function handleDragStart({ active }) {
    dragging.current = true;
    version.current += 1;
    setDrag({ cardId: active.id, lists: data.lists });
  }

  /** Where in the target list should the card go, given what it is hovering over? */
  function dropIndex(target, active, over) {
    const overIndex = target.cards.findIndex((c) => c.id === over.id);
    if (overIndex < 0) return target.cards.length;
    const top = active.rect.current.translated?.top ?? 0;
    return overIndex + (top > over.rect.top + over.rect.height / 2 ? 1 : 0);
  }

  // Moving between lists happens during the drag, so the target list makes room.
  function handleDragOver({ active, over }) {
    if (!over) return;
    setDrag((current) => {
      if (!current) return current;
      const from = findListId(current.lists, active.id);
      const to = findListId(current.lists, over.id);
      if (!to || from === to) return current;
      const target = current.lists.find((l) => l.id === to);
      return { ...current, lists: moveCard(current.lists, active.id, to, dropIndex(target, active, over)) };
    });
  }

  function handleDragEnd({ active, over }) {
    const current = drag;
    endDrag();
    if (!current || !over) return;

    let next = current.lists;
    const from = findListId(next, active.id);
    const to = findListId(next, over.id);
    const target = next.find((l) => l.id === to);
    if (!target) return;
    const overIndex = target.cards.findIndex((c) => c.id === over.id);
    if (from !== to) next = moveCard(next, active.id, to, dropIndex(target, active, over));
    else if (overIndex >= 0 && over.id !== active.id) next = moveCard(next, active.id, to, overIndex);

    // Skip saving if the card ended up exactly where it started.
    const place = (all) => {
      const list = all.find((l) => l.cards.some((c) => c.id === active.id));
      return `${list?.id}:${list?.cards.findIndex((c) => c.id === active.id)}`;
    };
    if (place(next) === place(data.lists)) return;

    const changes = planSave(next, active.id);
    mutate(
      async () => {
        for (const { id, ...change } of changes) await api.updateCard(id, change);
      },
      (d) => ({ ...d, lists: applyChanges(next, changes) }),
    );
  }

  function saveCard(changes) {
    const id = openCard.id;
    setOpenCardId(null);
    if (!Object.keys(changes).length) return;
    const moving = changes.list_id && changes.list_id !== openCard.list_id;
    const target = data.lists.find((l) => l.id === changes.list_id);
    const full = moving ? { ...changes, position: positionAtEnd(target.cards) } : changes;
    if (!moving) delete full.list_id;
    mutate(
      () => api.updateCard(id, full),
      (d) => {
        const moved = moving ? moveCard(d.lists, id, full.list_id, target.cards.length) : d.lists;
        return { ...d, lists: applyChanges(moved, [{ id, ...full }]) };
      },
    );
  }

  async function changeMembers(request) {
    version.current += 1;
    await request();
    await refresh();
  }

  async function removeMember(member) {
    const leaving = member.user_id === userId;
    const question = leaving ? 'Leave this board?' : `Remove ${member.profiles.email} from this board?`;
    if (!window.confirm(question)) return;
    await api.removeMember(boardId, member.user_id);
    if (leaving) window.location.hash = '#/';
    else await changeMembers(async () => {});
  }

  async function deleteBoard() {
    if (!window.confirm(`Delete "${board.title}" and everything on it? This cannot be undone.`)) return;
    if (await mutate(() => api.deleteBoard(boardId))) window.location.hash = '#/';
  }

  return (
    <main className="board">
      <div className="board-head">
        <a href="#/" className="back">← Boards</a>
        <EditableTitle
          as="h1"
          value={board.title}
          canEdit={isOwner}
          maxLength={100}
          label="Rename board"
          onSave={(title) =>
            mutate(() => api.renameBoard(boardId, title), (d) => ({ ...d, board: { ...d.board, title } }))
          }
        />
        <span className={`badge ${role}`}>{role}</span>
        <span className="save-state" role="status">{saving ? 'Saving…' : 'All changes saved'}</span>
        <button className="btn" onClick={() => setShowMembers(true)}>Members ({members.length})</button>
        {isOwner && <button className="btn danger" onClick={deleteBoard}>Delete board</button>}
      </div>

      {!canEdit && <p className="banner">You have view-only access to this board.</p>}
      {error && (
        <p className="banner error" role="alert">
          {error} <button className="btn link" onClick={() => setError('')}>Dismiss</button>
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={collisionFor(lists)}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={endDrag}
      >
        <div className="lists">
          {lists.map((list) => (
            <ListColumn
              key={list.id}
              list={list}
              canEdit={canEdit}
              onOpenCard={setOpenCardId}
              onRename={(title) =>
                mutate(
                  () => api.updateList(list.id, { title }),
                  (d) => ({ ...d, lists: d.lists.map((l) => (l.id === list.id ? { ...l, title } : l)) }),
                )
              }
              onDelete={() => {
                if (window.confirm(`Delete the list "${list.title}" and its ${list.cards.length} card(s)?`)) {
                  mutate(
                    () => api.deleteList(list.id),
                    (d) => ({ ...d, lists: d.lists.filter((l) => l.id !== list.id) }),
                  );
                }
              }}
              onAddCard={(title) =>
                // Show the saved row straight away, so the next card is placed after it.
                mutate(async () => {
                  const card = await api.addCard(boardId, list.id, title, positionAtEnd(list.cards));
                  setData((d) => ({
                    ...d,
                    lists: d.lists.map((l) => (l.id === list.id ? { ...l, cards: [...l.cards, card] } : l)),
                  }));
                })
              }
            />
          ))}
          {canEdit && (
            <div className="list new-list">
              <AddForm
                placeholder="New list name"
                button="Add list"
                maxLength={100}
                onAdd={(title) =>
                  mutate(async () => {
                    const list = await api.addList(boardId, title, positionAtEnd(data.lists));
                    setData((d) => ({ ...d, lists: [...d.lists, { ...list, cards: [] }] }));
                  })
                }
              />
            </div>
          )}
        </div>
        <DragOverlay>
          {activeCard && <div className="card overlay"><CardFace card={activeCard} /></div>}
        </DragOverlay>
      </DndContext>

      {openCard && (
        <CardModal
          key={openCard.id}
          card={openCard}
          lists={lists}
          canEdit={canEdit}
          onClose={() => setOpenCardId(null)}
          onSave={saveCard}
          onDelete={() => {
            if (!window.confirm('Delete this card?')) return;
            const id = openCard.id;
            setOpenCardId(null);
            mutate(
              () => api.deleteCard(id),
              (d) => ({ ...d, lists: d.lists.map((l) => ({ ...l, cards: l.cards.filter((c) => c.id !== id) })) }),
            );
          }}
        />
      )}
      {showMembers && (
        <MembersModal
          members={members}
          userId={userId}
          isOwner={isOwner}
          onClose={() => setShowMembers(false)}
          onAdd={(email, newRole) => changeMembers(() => api.addMember(boardId, email, newRole))}
          onChangeRole={(id, newRole) => changeMembers(() => api.setMemberRole(boardId, id, newRole))}
          onRemove={removeMember}
        />
      )}
    </main>
  );
}
