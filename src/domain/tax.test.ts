import test from "node:test";
import assert from "node:assert/strict";
import { splitStayTaxDaysByMonth } from "./tax";
import type { Stay } from "./types";

test("rozdělí započaté dny pobytu mezi kalendářní měsíce a nepočítá den příjezdu", () => {
  const stay: Stay = { id: "stay", checkIn: "2026-08-30", checkOut: "2026-09-03", guests: 2, preparationGuests: 2, status: "planned", source: "manual", note: "" };
  assert.deepEqual([...splitStayTaxDaysByMonth(stay)], [["2026-08", ["2026-08-31"]], ["2026-09", ["2026-09-01", "2026-09-02", "2026-09-03"]]]);
});
