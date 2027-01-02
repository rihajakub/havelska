import { groupTaxDaysByMonth } from "./tax";
import type { CheckInGuest, Stay } from "./types";

export const LOCAL_TAX_RATE = 50;
export type GuestEvidence = {
  stayId: string;
  guests?: Pick<CheckInGuest, "birthDate">[];
  submittedAt?: string;
  expectedGuestCount?: number;
};

export function ageOn(birthDate: string, date: string) {
  const birth = new Date(`${birthDate}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !Number.isFinite(birth.getTime()) || birth.toISOString().slice(0, 10) !== birthDate || birthDate > date) return NaN;
  let age = Number(date.slice(0, 4)) - birth.getUTCFullYear();
  if (date.slice(5) < birthDate.slice(5)) age--;
  return age;
}

export function summarizeTaxGuests(stay: Stay, guests: GuestEvidence["guests"] = [], registration?: Pick<GuestEvidence, "submittedAt" | "expectedGuestCount">, taxDate = stay.checkIn) {
  const ages = guests.map(guest => ageOn(guest.birthDate, taxDate));
  const automaticMinors = ages.filter(age => age < 18).length;
  const knownAdults = ages.filter(age => age >= 18).length;
  // Airbnb imports default to four guests until the host confirms the actual count.
  const confirmed = stay.source === "manual" || stay.guestCountManuallySet;
  const submittedGroup = Boolean(registration?.submittedAt && guests.length > 0 && guests.length === registration.expectedGuestCount);
  const expectedGuests = !confirmed && submittedGroup ? guests.length : stay.guests;
  // Never omit an evidenced guest, even if the reservation count is too low.
  const baseGuests = Math.max(expectedGuests, guests.length);
  const missingAges = baseGuests - automaticMinors - knownAdults;
  const manualExemptions = Math.min(stay.taxExemptGuests ?? 0, baseGuests - automaticMinors);
  const chargeableGuests = baseGuests - automaticMinors - manualExemptions;
  const complete = guests.length === expectedGuests && missingAges === 0;
  return { recordedGuests: guests.length, expectedGuests, automaticMinors, knownAdults, missingAges, manualExemptions, chargeableGuests, complete };
}

export function buildMonthlyTaxReports(stays: Stay[], evidence: GuestEvidence[]) {
  const guestsByStay = new Map(evidence.map(item => [item.stayId, item]));
  return new Map([...groupTaxDaysByMonth(stays).entries()].map(([month, entries]) => {
    const rows = entries.map(({ stay, dates }) => {
      const item = guestsByStay.get(stay.id);
      const daily = dates.map(date => summarizeTaxGuests(stay, item?.guests, item, date));
      const counts = daily[0];
      const chargeablePersonDays = daily.reduce((sum, day) => sum + day.chargeableGuests, 0);
      const minorPersonDays = daily.reduce((sum, day) => sum + day.automaticMinors, 0);
      const otherExemptPersonDays = daily.reduce((sum, day) => sum + day.manualExemptions, 0);
      return { stay, dates, days: dates.length, ...counts, complete: daily.every(day => day.complete), chargeablePersonDays, minorPersonDays, otherExemptPersonDays, amount: chargeablePersonDays * LOCAL_TAX_RATE };
    });
    return [month, { rows, total: rows.reduce((sum, row) => sum + row.amount, 0), complete: rows.every(row => row.complete) }] as const;
  }));
}
