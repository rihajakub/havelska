import type { CheckInGuest, CheckInRegistration } from "./types";
import { normalizeTravelDocumentNumber } from "../data/document-validation";

export class GuestCorrectionError extends Error {}
export class GuestSubmissionError extends Error {}

const normalizedName = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
export function isDuplicateGuest(a: CheckInGuest, b: CheckInGuest) {
  const samePerson = normalizedName(a.firstName) === normalizedName(b.firstName) &&
    normalizedName(a.lastName) === normalizedName(b.lastName) && a.birthDate === b.birthDate;
  const sameDocument = normalizedName(a.nationality) === normalizedName(b.nationality) &&
    normalizedName(a.travelDocumentType) === normalizedName(b.travelDocumentType) &&
    Boolean(a.travelDocumentNumber) && normalizeTravelDocumentNumber(a.travelDocumentNumber) === normalizeTravelDocumentNumber(b.travelDocumentNumber);
  return samePerson || sameDocument;
}

export function correctGuest(guests: CheckInGuest[], index: number, replacement?: CheckInGuest) {
  if (!Number.isInteger(index) || index < 0 || index >= guests.length)
    throw new GuestCorrectionError("Host již neexistuje. Obnov stránku.");
  if (replacement && guests.some((guest, i) => i !== index && isDuplicateGuest(guest, replacement)))
    throw new GuestCorrectionError("Tento host je v rezervaci již evidován. Nejprve odstraň duplicitní záznam.");
  return replacement ? guests.map((guest, i) => i === index ? replacement : guest) : guests.filter((_, i) => i !== index);
}

export function updateRegistrationAfterCorrection(registration: CheckInRegistration, count: number, expected: number, removed: boolean, now: Date) {
  registration.expectedGuestCount = expected;
  if (registration.reportedAt) registration.reportCorrectionRequired = true;
  registration.reportedAt = undefined;
  if (count < expected) {
    registration.submittedAt = undefined;
    if (removed && new Date(registration.expiresAt) < now)
      registration.expiresAt = new Date(now.getTime() + 7 * 86400000).toISOString();
  } else {
    registration.submittedAt ??= now.toISOString();
  }
}

export function appendGuestSubmission(current: CheckInGuest[], incoming: CheckInGuest[], expected: number, submitted: boolean, mode: "group" | "individual") {
  if (submitted || current.length >= expected || (mode === "group" && current.length > 0))
    throw new GuestSubmissionError("Guest details have already been saved. Please reload the form or contact your host.");
  if ((mode === "group" && incoming.length !== expected) || (mode === "individual" && incoming.length !== 1) || current.length + incoming.length > expected)
    throw new GuestSubmissionError("The number of guests is invalid. Please reload the form or contact your host.");
  const next = [...current];
  for (const guest of incoming) {
    if (next.some(existing => isDuplicateGuest(existing, guest)))
      throw new GuestSubmissionError("These guest details have already been registered. Please contact your host if you need to correct them.");
    next.push(guest);
  }
  return next;
}
