// Cards and lists are ordered by a decimal "position". Moving one item only
// needs one row to change: give it a number between its two new neighbours.
export const GAP = 1024;

export function positionBetween(before, after) {
  if (before === undefined && after === undefined) return GAP;
  if (before === undefined) return after - GAP;
  if (after === undefined) return before + GAP;
  return (before + after) / 2;
}

export const positionAtEnd = (items) => positionBetween(items.at(-1)?.position, undefined);

// After very many moves into the same spot the numbers get too close to split.
export const isTooTight = (before, after) =>
  before !== undefined && after !== undefined && after - before < 1e-6;
