import test from "node:test";
import assert from "node:assert/strict";
import { ageOn, buildMonthlyTaxReports } from "./tax-report";
import type { Stay } from "./types";

const stay: Stay = { id: "s1", checkIn: "2026-10-01", checkOut: "2026-10-04", guests: 2, preparationGuests: 2, status: "completed", note: "", source: "airbnb" };

test("určí věk hosta v den příjezdu", () => {
  assert.equal(ageOn("2008-10-02", "2026-10-01"), 17);
  assert.equal(ageOn("2008-10-01", "2026-10-01"), 18);
});

test("spočítá poplatek ze záznamů hostů a označí chybějící údaje", () => {
  const complete = buildMonthlyTaxReports([stay], [{ stayId: "s1", guests: [{ birthDate: "1990-01-01" }, { birthDate: "2010-01-01" }] }]).get("2026-10")!;
  assert.equal(complete.total, 150);
  assert.equal(complete.complete, true);
  assert.equal(complete.rows[0].automaticMinors, 1);
  const estimate = buildMonthlyTaxReports([stay], []).get("2026-10")!;
  assert.equal(estimate.total, 300);
  assert.equal(estimate.complete, false);
});

test("odečte evidované děti i při neúplném check-inu a neodečítá neplatné datum", () => {
  const report = buildMonthlyTaxReports([{ ...stay, guests: 4 }], [{ stayId: stay.id, guests: [{ birthDate: "2010-01-01" }, { birthDate: "2026-02-31" }] }]).get("2026-10")!;
  assert.equal(report.total, 450);
  assert.equal(report.rows[0].automaticMinors, 1);
  assert.equal(report.rows[0].missingAges, 3);
  assert.equal(report.complete, false);
});

test("dokončený check-in nahradí nepotvrzený výchozí počet z Airbnb", () => {
  const guests = [{ birthDate: "1990-01-01" }, { birthDate: "2010-01-01" }];
  const item = { stayId: stay.id, guests, submittedAt: "2026-10-01", expectedGuestCount: 2 };
  const imported = { ...stay, guests: 4 };
  assert.equal(buildMonthlyTaxReports([imported], [item]).get("2026-10")!.total, 150);
  const confirmed = { ...imported, guestCountManuallySet: true };
  const report = buildMonthlyTaxReports([confirmed], [item]).get("2026-10")!;
  assert.equal(report.total, 450);
  assert.equal(report.complete, false);
});

test("započte všechny evidované hosty, když je rezervovaný počet příliš nízký", () => {
  const report = buildMonthlyTaxReports([stay], [{ stayId: stay.id, guests: [{ birthDate: "1990-01-01" }, { birthDate: "1991-01-01" }, { birthDate: "2010-01-01" }] }]).get("2026-10")!;
  assert.equal(report.total, 300);
  assert.equal(report.complete, false);
});
