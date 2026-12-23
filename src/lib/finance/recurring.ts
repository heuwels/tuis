// The rules of a recurring cost: the next due date, the yearly cost and the
// change in price. The app has the same file for its demo. If you change one,
// change both: a test in the app compares them.

export const COST_KINDS = ["insurance", "bill", "subscription", "membership"] as const;
export type CostKind = (typeof COST_KINDS)[number];

export const PERIOD_UNITS = ["week", "month", "year"] as const;
export type PeriodUnit = (typeof PERIOD_UNITS)[number];

/** What the household did when the price came. */
export const OUTCOMES = ["stayed", "haggled", "switched"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface Period {
  everyCount: number;
  everyUnit: PeriodUnit;
}

export interface PriceEntry {
  id: number;
  date: string;
  amount: number;
  provider: string | null;
  outcome: Outcome | null;
  notes: string | null;
}

export interface CostRules extends Period {
  nextDue: string;
  autoRenews: boolean;
  isEstimate: boolean;
  endedOn: string | null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Add periods to a date. The 31st becomes the last day of a shorter month. */
export function addPeriods(date: string, period: Period, times: number): string {
  const n = period.everyCount * times;
  const d = new Date(`${date}T00:00:00Z`);
  if (period.everyUnit === "week") {
    d.setUTCDate(d.getUTCDate() + 7 * n);
    return iso(d);
  }
  const months = period.everyUnit === "year" ? n * 12 : n;
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0));
  return iso(new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d.getUTCDate(), last.getUTCDate()))));
}

export function periodsPerYear(period: Period): number {
  return { week: 52, month: 12, year: 1 }[period.everyUnit] / period.everyCount;
}

/** The first due date after `date`, at least one period after the current one. */
export function dueAfter(nextDue: string, period: Period, date: string): string {
  let times = 1;
  while (addPeriods(nextDue, period, times) <= date) times++;
  return addPeriods(nextDue, period, times);
}

/** The next due date. A cost that renews by itself moves on. Another cost stays late until someone records it. */
export function dueOn(cost: CostRules, today: string): string {
  let date = cost.nextDue;
  if (cost.autoRenews) for (let times = 1; date < today; times++) date = addPeriods(cost.nextDue, cost, times);
  return date;
}

/** Oldest first. */
export function sortPrices<T extends PriceEntry>(prices: T[]): T[] {
  return [...prices].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

export interface CostFigures {
  /** The price for one period. An estimate is the average of the last 12 months. Null when there is no price. */
  amount: number | null;
  yearly: number;
  monthly: number;
  dueOn: string;
  /** It renewed by itself, and nobody recorded the new price. Only for a period of a year or more. */
  needsPrice: boolean;
  /** The last price against the one before it. Null for an estimate, or with one price. */
  change: { from: number; to: number; amount: number; percent: number | null } | null;
  /** The date of the first price in a row from the current provider. */
  withProviderSince: string | null;
}

export function costFigures(cost: CostRules & { provider: string | null; prices: PriceEntry[] }, today: string): CostFigures {
  const prices = sortPrices(cost.prices);
  const latest = prices.at(-1);
  let amount = latest?.amount ?? null;
  if (cost.isEstimate && latest) {
    const from = addPeriods(today, { everyCount: 1, everyUnit: "year" }, -1);
    const recent = prices.filter((p) => p.date > from);
    if (recent.length > 0) amount = recent.reduce((s, p) => s + p.amount, 0) / recent.length;
  }
  const yearly = cost.endedOn ? 0 : (amount ?? 0) * periodsPerYear(cost);

  const before = prices.at(-2);
  const change =
    !cost.isEstimate && latest && before
      ? { from: before.amount, to: latest.amount, amount: latest.amount - before.amount, percent: before.amount > 0 ? ((latest.amount - before.amount) / before.amount) * 100 : null }
      : null;

  const same = (p: PriceEntry) => (p.provider ?? cost.provider ?? "").trim().toLowerCase() === (cost.provider ?? "").trim().toLowerCase();
  let withProviderSince: string | null = null;
  if (cost.provider) for (let i = prices.length - 1; i >= 0 && same(prices[i]); i--) withProviderSince = prices[i].date;

  return {
    amount,
    yearly,
    monthly: yearly / 12,
    dueOn: dueOn(cost, today),
    needsPrice: !cost.endedOn && cost.autoRenews && periodsPerYear(cost) <= 1 && cost.nextDue < today,
    change,
    withProviderSince,
  };
}
