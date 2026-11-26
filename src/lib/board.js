// Pure helpers for moving cards around the board held in memory.
import { GAP, isTooTight, positionBetween } from './positions.js';

export const containerId = (listId) => `list:${listId}`;

/** Which list does this drag id (a card id or "list:<id>") belong to? */
export function findListId(lists, id) {
  const text = String(id);
  if (text.startsWith('list:')) return text.slice(5);
  return lists.find((list) => list.cards.some((card) => card.id === text))?.id;
}

/** Return new lists with the card placed at `index` inside `toListId`. */
export function moveCard(lists, cardId, toListId, index) {
  const card = lists.flatMap((l) => l.cards).find((c) => c.id === cardId);
  if (!card || !lists.some((l) => l.id === toListId)) return lists;
  return lists.map((list) => {
    const cards = list.cards.filter((c) => c.id !== cardId);
    if (list.id === toListId) cards.splice(index, 0, { ...card, list_id: toListId });
    return { ...list, cards };
  });
}

/**
 * Work out what to save for a card that now sits where it should in `lists`.
 * Usually one row changes. If neighbours are too close, the whole list is renumbered.
 */
export function planSave(lists, cardId) {
  const list = lists.find((l) => l.cards.some((c) => c.id === cardId));
  const index = list.cards.findIndex((c) => c.id === cardId);
  const before = list.cards[index - 1]?.position;
  const after = list.cards[index + 1]?.position;

  if (isTooTight(before, after)) {
    return list.cards.map((c, i) => ({ id: c.id, list_id: list.id, position: (i + 1) * GAP }));
  }
  return [{ id: cardId, list_id: list.id, position: positionBetween(before, after) }];
}

export function applyChanges(lists, changes) {
  const byId = new Map(changes.map((c) => [c.id, c]));
  return lists.map((list) => ({
    ...list,
    cards: list.cards.map((card) => ({ ...card, ...byId.get(card.id) })),
  }));
}
