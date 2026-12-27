import { test } from "node:test";
import assert from "node:assert/strict";
import { appendGuestSubmission, correctGuest, updateRegistrationAfterCorrection, isDuplicateGuest } from "./check-in-guests";
import type { CheckInGuest, CheckInRegistration } from "./types";
const guest = (i: number): CheckInGuest => ({ firstName: `Test ${i}`, lastName: "Person", birthDate: "1990-01-01", nationality: "France", travelDocumentType: "Passport", travelDocumentNumber: `TEST${i}85`, visaOrResidence: "N/A", foreignAddress: "Test address", purposeOfStay: "Tourism" });
const now = new Date("2026-12-27T09:00:00Z");
const registration = (): CheckInRegistration => ({ id: "reg", stayId: "stay", tokenHash: "hash", encryptedToken: "cipher", createdAt: now.toISOString(), expiresAt: "2027-01-03T23:59:59Z", expectedGuestCount: 4, submittedAt: now.toISOString(), reportedAt: now.toISOString() });
test("owner removes only the duplicate; same token and four reserved places remain", () => {
  const r = registration(); const guests = [guest(1), guest(2), guest(2), guest(3)];
  const next = correctGuest(guests, 2);
  updateRegistrationAfterCorrection(r, next.length, 4, true, now);
  assert.deepEqual(next, [guest(1), guest(2), guest(3)]); assert.equal(r.tokenHash, "hash"); assert.equal(r.expectedGuestCount, 4); assert.equal(r.submittedAt, undefined); assert.equal(r.reportedAt, undefined); assert.equal(r.reportCorrectionRequired, true);
  assert.deepEqual(appendGuestSubmission(next, [guest(4)], 4, false, "individual"), [guest(1), guest(2), guest(3), guest(4)]);
});
test("owner can correct a single row without reopening a completed form", () => {
  const r = registration(); const replacement = { ...guest(1), birthDate: "2015-01-01" };
  const next = correctGuest([guest(1), guest(2), guest(3), guest(4)], 0, replacement);
  updateRegistrationAfterCorrection(r, next.length, 4, false, now);
  assert.equal(next[0].birthDate, "2015-01-01"); assert.equal(next[1].firstName, "Test 2"); assert.ok(r.submittedAt); assert.equal(r.reportedAt, undefined);
});
test("public submission never replaces existing people or adjusts reserved count", () => {
  assert.throws(() => appendGuestSubmission([guest(1)], [guest(2), guest(3), guest(4), guest(5)], 4, false, "group"));
  assert.throws(() => appendGuestSubmission([], [guest(1)], 4, false, "group"));
  assert.throws(() => appendGuestSubmission([guest(1)], [guest(2), guest(3)], 4, false, "individual"));
  assert.throws(() => appendGuestSubmission([guest(1), guest(2), guest(3), guest(4)], [guest(5)], 4, true, "individual"));
});
test("duplicates are rejected both within group and against previously saved guests", () => {
  assert.equal(isDuplicateGuest(guest(1), {...guest(1), firstName: " TEST 1 "}), true);
  assert.throws(() => appendGuestSubmission([], [guest(1), guest(1), guest(3), guest(4)], 4, false, "group"), /already been registered/);
  assert.throws(() => appendGuestSubmission([guest(1)], [guest(1)], 4, false, "individual"), /already been registered/);
  assert.throws(() => correctGuest([guest(1), guest(2)], 1, guest(1)));
});
test("removing the final person reopens expired link for seven days, edit does not extend expiry", () => {
  const r = {...registration(), expiresAt: "2026-12-01T00:00:00Z"};
  updateRegistrationAfterCorrection(r, 0, 4, true, now);
  assert.equal(r.expiresAt, "2027-01-03T09:00:00.000Z");
  assert.equal(r.submittedAt, undefined);
  assert.equal(appendGuestSubmission([], [guest(1),guest(2),guest(3),guest(4)], 4, false, "group").length, 4);
});
