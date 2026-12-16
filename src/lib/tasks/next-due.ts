import { addDays, addMonths, addWeeks, format } from "date-fns";

type Step = (date: Date) => Date;

const STEPS: Record<string, Step> = {
  daily: (d) => addDays(d, 1),
  "twice-weekly": (d) => addDays(d, 3),
  weekly: (d) => addWeeks(d, 1),
  "weekly (ad-hoc)": (d) => addWeeks(d, 1),
  "bi-weekly": (d) => addWeeks(d, 2),
  fortnightly: (d) => addWeeks(d, 2),
  monthly: (d) => addMonths(d, 1),
  quarterly: (d) => addMonths(d, 3),
  "bi-annually": (d) => addMonths(d, 6),
  annual: (d) => addMonths(d, 12),
  annually: (d) => addMonths(d, 12),
};

/**
 * Next due date (yyyy-MM-dd) after a completion, or null for ad-hoc or
 * unknown frequencies.
 */
export function calculateNextDue(frequency: string, completedDate: Date): string | null {
  const step = STEPS[frequency.trim().toLowerCase()];
  return step ? format(step(completedDate), "yyyy-MM-dd") : null;
}
