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


test("silvestrovský pobyt rozdělí do měsíců, v každém odečte děti", () => {
  const crossing = { ...stay, checkIn: "2026-12-30", checkOut: "2027-01-04", guests: 4 };
  const evidence = [{ stayId: stay.id, guests: [{ birthDate: "1990-01-01" }, { birthDate: "1995-01-01" }, { birthDate: "2015-01-01" }, { birthDate: "2018-01-01" }] }];
  const reports = buildMonthlyTaxReports([crossing], evidence);
  const dec = reports.get("2026-12")!, jan = reports.get("2027-01")!;
  assert.equal(dec.rows[0].days, 1);
  assert.equal(jan.rows[0].days, 4);
  assert.equal(dec.rows[0].minorPersonDays, 2);
  assert.equal(jan.rows[0].minorPersonDays, 8);
  assert.equal(dec.total, 100);
  assert.equal(jan.total, 400);
});

test("host, který během pobytu dosáhne 18 let, platí až ode dne narozenin", () => {
  const reports = buildMonthlyTaxReports([stay], [{ stayId: stay.id, guests: [{ birthDate: "1990-01-01" }, { birthDate: "2008-10-03" }] }]);
  const row = reports.get("2026-10")!.rows[0];
  assert.equal(row.minorPersonDays, 1);
  assert.equal(row.chargeablePersonDays, 5);
  assert.equal(row.amount, 250);
});

test("prosincový souhrn: sedm pobytů, 65 zpoplatněných a 15 osvobozených osobodnů", () => {
  const groups = [["03","06",4,0],["10","13",3,1],["15","19",2,1],["19","23",2,2],["23","26",4,0],["26","29",4,0],["30","04",4,0]] as const;
  const stays = groups.map(([start,end,adults,minors],i) => ({ ...stay, id: `s${i}`, checkIn: `2026-12-${start}`, checkOut: i === 6 ? `2027-01-${end}` : `2026-12-${end}`, guests: adults + minors }));
  const evidence = groups.map(([, ,adults,minors],i) => ({ stayId: `s${i}`, guests: [...Array.from({ length: adults }, () => ({ birthDate: "1990-01-01" })), ...Array.from({ length: minors }, () => ({ birthDate: "2015-01-01" }))] }));
  const dec = buildMonthlyTaxReports(stays,evidence).get("2026-12")!;
  assert.equal(dec.total, 3250);
  assert.equal(dec.rows.reduce((sum,row) => sum + row.chargeablePersonDays, 0), 65);
  assert.equal(dec.rows.reduce((sum,row) => sum + row.minorPersonDays, 0), 15);
  assert.equal(dec.complete, true);
});
