import { groupTaxNightsByMonth } from "./tax";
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

export function summarizeTaxGuests(stay: Stay, guests: GuestEvidence["guests"] = [], registration?: Pick<GuestEvidence, "submittedAt" | "expectedGuestCount">) {
  const ages = guests.map(guest => ageOn(guest.birthDate, stay.checkIn));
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
  return new Map([...groupTaxNightsByMonth(stays).entries()].map(([month, entries]) => {
    const rows = entries.map(({ stay, nights }) => {
      const item = guestsByStay.get(stay.id);
      const counts = summarizeTaxGuests(stay, item?.guests, item);
      return { stay, nights, ...counts, amount: counts.chargeableGuests * nights * LOCAL_TAX_RATE };
    });
    return [month, { rows, total: rows.reduce((sum, row) => sum + row.amount, 0), complete: rows.every(row => row.complete) }] as const;
  }));
}
