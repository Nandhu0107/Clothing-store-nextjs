// Size ordering for clothing. Letter sizes follow the usual scale; numeric
// sizes (waist, kids' ages) sort numerically after them; anything unknown
// keeps its original order at the end.

const LETTER_RANK: Record<string, number> = {
  XXXS: 0, "3XS": 0, XXS: 1, "2XS": 1, XS: 2, S: 3, M: 4, L: 5, XL: 6,
  XXL: 7, "2XL": 7, XXXL: 8, "3XL": 8, "4XL": 9, "5XL": 10, "6XL": 11,
};

const FREE_SIZE = /^(free ?size|one ?size|fs|os)$/i;

/** Lower ranks sort first. */
export function sizeRank(size: string): number {
  const s = size.trim().toUpperCase();
  if (s in LETTER_RANK) return LETTER_RANK[s]!;
  if (FREE_SIZE.test(s)) return 50;
  const numeric = Number.parseFloat(s);
  if (Number.isFinite(numeric) && /^\d/.test(s)) return 100 + numeric;
  return 10_000;
}

export function sortSizes<T extends string>(sizes: readonly T[]): T[] {
  return sizes
    .map((size, index) => ({ size, index, rank: sizeRank(size) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ size }) => size);
}

export const SIZE_PRESETS: { label: string; sizes: string[] }[] = [
  { label: "XS – XXL", sizes: ["XS", "S", "M", "L", "XL", "XXL"] },
  { label: "S – XL", sizes: ["S", "M", "L", "XL"] },
  { label: "Waist 28 – 36", sizes: ["28", "30", "32", "34", "36"] },
  { label: "Free size", sizes: ["Free Size"] },
];
