// How a dragged card decides what it is over, for mouse, touch and keyboard.
import { closestCenter, pointerWithin } from '@dnd-kit/core';
import { containerId, findListId } from './board.js';

/** Find the list under the card, then the nearest card inside that list. */
export function collisionFor(lists) {
  return (args) => {
    const { pointerCoordinates, collisionRect, droppableContainers, droppableRects } = args;
    let under = [];

    if (pointerCoordinates) {
      under = pointerWithin(args);
      const card = under.find((hit) => !String(hit.id).startsWith('list:'));
      if (card) return [card];
    } else {
      // Keyboard dragging has no pointer, so use the middle of the card.
      const middle = collisionRect.left + collisionRect.width / 2;
      const list = lists.find((l) => {
        const rect = droppableRects.get(containerId(l.id));
        return rect && middle >= rect.left && middle <= rect.right;
      });
      if (list) under = [{ id: containerId(list.id) }];
    }

    if (!under.length) return [];
    const list = lists.find((l) => l.id === findListId(lists, under[0].id));
    const ids = new Set(list?.cards.map((c) => c.id));
    const inside = droppableContainers.filter((c) => ids.has(c.id));
    return inside.length ? closestCenter({ ...args, droppableContainers: inside }) : under;
  };
}

/** Arrow keys: up and down step between cards, left and right between lists. */
export function keyboardMoves(listsRef) {
  return (event, { context }) => {
    const { active, over, droppableRects } = context;
    const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.code];
    if (!step || !active) return undefined;
    event.preventDefault();

    const lists = listsRef.current;
    const at = over?.id ?? active.id;
    const listIndex = lists.findIndex((l) => l.id === findListId(lists, at));
    if (listIndex < 0) return undefined;
    const cardIndex = lists[listIndex].cards.findIndex((c) => c.id === at);

    const [across, down] = step;
    const list = lists[listIndex + across];
    if (!list) return undefined;
    const index = across ? Math.min(Math.max(cardIndex, 0), list.cards.length - 1) : cardIndex + down;
    const card = list.cards[index];
    if (!card && !across) return undefined;

    const rect = droppableRects.get(card ? card.id : containerId(list.id));
    if (!rect) return undefined;
    // An empty list has no card to line up with, so aim just below its heading.
    return card ? { x: rect.left, y: rect.top } : { x: rect.left + 10, y: rect.top + 48 };
  };
}
