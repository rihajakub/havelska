import type { Stay } from "./types";

// Praha 1: every started calendar day except arrival, including departure.
// UTC arithmetic on ISO dates avoids DST shifts and assigns each day to its month.
export type MonthlyTaxStay = { stay: Stay; dates: string[] };

export function splitStayTaxDaysByMonth(stay: Stay): Map<string, string[]> {
  const result = new Map<string, string[]>();
  const day = new Date(`${stay.checkIn}T00:00:00Z`);
  const end = new Date(`${stay.checkOut}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  for (; day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    const month = date.slice(0, 7);
    result.set(month, [...(result.get(month) ?? []), date]);
  }
  return result;
}

export function groupTaxDaysByMonth(stays: Stay[]) {
  const groups = new Map<string, MonthlyTaxStay[]>();
  for (const stay of stays) {
    for (const [month, dates] of splitStayTaxDaysByMonth(stay)) {
      groups.set(month, [...(groups.get(month) ?? []), { stay, dates }]);
    }
  }
  return groups;
}
