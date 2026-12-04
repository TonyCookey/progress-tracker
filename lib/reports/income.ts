export type MoneyItem = { description: string; amount: number };

const round = (n: number) => Math.round(n * 100) / 100;
export const sumItems = (items: { amount: number | string }[]) => round(items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0));

/**
 * A report stores its full income (or null: "use the offerings in the app") plus the other
 * income lines that are part of it. Whatever the lines don't cover is offerings.
 */
export function splitIncome(income: number | null, items: MoneyItem[], appOfferings: number) {
  const other = sumItems(items);
  const total = income ?? round(appOfferings + other);
  return { total, other, offerings: round(total - other) };
}
