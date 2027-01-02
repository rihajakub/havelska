import Link from "next/link";
import { clearTaxSettlementStatus, markTaxSettlement, saveTaxExemption } from "@/app/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import { getAppData, getCheckInRegistrations } from "@/data/repository";
import { buildMonthlyTaxReports } from "@/domain/tax-report";

export const dynamic = "force-dynamic";
const date = new Intl.DateTimeFormat("cs-CZ", {
  day: "numeric",
  month: "numeric",
});
const monthName = new Intl.DateTimeFormat("cs-CZ", {
  month: "long",
  year: "numeric",
});
const fromIso = (value: string) => new Date(`${value}T12:00:00`);

export default async function LocalTaxPage() {
  const data = await getAppData();
  let registrations: Awaited<ReturnType<typeof getCheckInRegistrations>> = [];
  let registrationError = "";
  try {
    registrations = await getCheckInRegistrations();
  } catch (error) {
    registrationError =
      error instanceof Error
        ? error.message
        : "Data hostů se nepodařilo načíst.";
  }
  const settlements = new Map(
    (data.taxSettlements ?? []).map((item) => [item.month, item]),
  );
  const reports = buildMonthlyTaxReports(
    data.stays.filter((stay) => stay.status !== "cancelled"),
    registrations.map((item) => ({
      stayId: item.stay.id,
      guests: item.guests,
      submittedAt: item.registration.submittedAt,
      expectedGuestCount: item.registration.expectedGuestCount,
    })),
  );
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const previousDate = new Date(now.getFullYear(), now.getMonth() - 1, 1, 12);
  const previousMonth = `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, "0")}`;
  for (const month of [currentMonth, previousMonth, ...settlements.keys()]) {
    if (!reports.has(month)) reports.set(month, { rows: [], total: 0, complete: true });
  }
  const months = [...reports.entries()].sort(([a], [b]) => {
    const aPaid = Boolean(settlements.get(a)?.paidAt);
    const bPaid = Boolean(settlements.get(b)?.paidAt);
    if (aPaid !== bPaid) return aPaid ? 1 : -1;
    if (a === currentMonth) return -1;
    if (b === currentMonth) return 1;
    if (!aPaid && (a < currentMonth) !== (b < currentMonth)) return a < currentMonth ? -1 : 1;
    if (!aPaid && a > currentMonth && b > currentMonth)
      return a.localeCompare(b);
    return b.localeCompare(a);
  });
  const reportMonths = months.filter(([, report]) => report.rows.length > 0);
  const awaitingReport = reportMonths.filter(([month]) => month < currentMonth && !settlements.get(month)?.reportedAt);
  const awaitingPayment = reportMonths.filter(([month]) => {
    const settlement = settlements.get(month);
    return month < currentMonth && !settlement?.paidAt;
  });
  const estimates = reportMonths.filter(([month]) => month >= currentMonth && !settlements.get(month)?.paidAt);
  const paidMonths = reportMonths.filter(([month]) => Boolean(settlements.get(month)?.paidAt));
  const amountFor = (items: typeof months) => items.reduce((total, [, report]) => total + report.total, 0);

  return (
    <>
      <section className="page-heading split">
        <div>
          <h1>Poplatky z pobytu</h1>
          <p>
            Praha 1: 50 Kč za osobu a započatý den mimo den příjezdu. Každý den patří do svého kalendářního měsíce. Děti do 18 let se automaticky odečítají podle data narození v domovní knize. Chybějící údaje jsou započtené jako odhad.
          </p>
        </div>
        <Link className="button secondary" href="/dashboard#upcoming-stays">Rezervace a check-in</Link>
      </section>
      {registrationError && <p className="tax-warning">{registrationError}</p>}
      <section className="tax-status-bar" aria-label="Stav turistické daně">
        <TaxStatusMenu label="K ohlášení" tone="warning" items={awaitingReport} amount={amountFor(awaitingReport)} />
        <TaxStatusMenu label="K úhradě · uzavřené měsíce" tone="attention" items={awaitingPayment} amount={amountFor(awaitingPayment)} />
        <TaxStatusMenu label="Průběžné a budoucí odhady" tone="attention" items={estimates} amount={amountFor(estimates)} />
        <TaxStatusMenu label="Zaplaceno" tone="success" items={paidMonths} amount={amountFor(paidMonths)} />
      </section>
      <div className="tax-list">
        {months.map(([month, report]) => {
          const settlement = settlements.get(month);
          const due = new Date(`${month}-01T12:00:00`);
          due.setMonth(due.getMonth() + 1);
          due.setDate(15);
          const paid = Boolean(settlement?.paidAt);
          return (
            <section
              className={`tax-card${paid ? " tax-card-paid" : ""}${month === currentMonth ? " tax-card-current" : ""}`}
              key={month}
              id={`tax-${month}`}
            >
              <div className="tax-card-heading">
                <div>
                  <div className="tax-month-label">
                    <span className="eyebrow">
                      {monthName.format(fromIso(`${month}-01`))}
                    </span>
                    {month === currentMonth && (
                      <span className="status-pill current">
                        Aktuální měsíc
                      </span>
                    )}
                    {paid && (
                      <span className="status-pill success">✓ Zaplaceno</span>
                    )}
                  </div>
                  <h2>{report.total.toLocaleString("cs-CZ")} Kč</h2>
                  <p>
                    {report.rows.length}{" "}
                    {report.rows.length === 1 ? "pobyt" : "pobytů"} · termín
                    úhrady do 15. dne následujícího měsíce (
                    {new Intl.DateTimeFormat("cs-CZ", {
                      day: "numeric",
                      month: "numeric",
                      year: "numeric",
                    }).format(due)}
                    ).
                  </p>
                  {report.rows.length > 0 && <p className="tax-person-nights">{report.rows.reduce((sum, row) => sum + row.chargeablePersonDays, 0)} zpoplatněných osobodnů · {report.rows.reduce((sum, row) => sum + row.minorPersonDays, 0)} osobodnů dětí osvobozeno</p>}
                  {paid && <small>Částka je aktuální přepočet, nikoli potvrzení skutečně zaplacené částky.</small>}
                  {!report.complete && (
                    <p className="tax-warning">
                      Odhad: u některých pobytů chybí údaje všech hostů.
                    </p>
                  )}
                </div>
                <div className="tax-status">
                  <span className={report.complete ? "done" : ""}>
                    {report.complete ? "Data kompletní ✓" : "Data neúplná"}
                  </span>
                  <span className={settlement?.reportedAt ? "done" : ""}>
                    Hlášení {settlement?.reportedAt ? "✓" : "—"}
                  </span>
                  <span className={paid ? "done" : ""}>
                    Platba {paid ? "✓" : "—"}
                  </span>
                </div>
              </div>
              {report.rows.length > 0 ? (
                <div className="tax-stays">
                  {report.rows.map((row) => (
                    <form
                      action={saveTaxExemption}
                      key={`${row.stay.id}-${month}`}
                    >
                      <input type="hidden" name="stayId" value={row.stay.id} />
                      <span>
                        {date.format(fromIso(row.stay.checkIn))} –{" "}
                        {date.format(fromIso(row.stay.checkOut))} · {row.days}{" "}
                        dní v měsíci · {row.chargeablePersonDays} zpoplatněných osobodnů ·{" "}
                        {row.amount.toLocaleString("cs-CZ")} Kč
                        <small>
                          Započteno {date.format(fromIso(row.dates[0]))}–{date.format(fromIso(row.dates[row.dates.length - 1]))} · {row.minorPersonDays} osvobozených osobodnů dětí{row.otherExemptPersonDays > 0 && ` · ${row.otherExemptPersonDays} dalších osvobozených osobodnů`}<br/>
                          {row.recordedGuests}/{row.expectedGuests} hostů v domovní knize · {row.knownAdults} dospělí · {row.automaticMinors} dětí (k prvnímu dni výpočtu)
                          {row.missingAges > 0 && ` · ${row.missingAges} bez data narození`}
                          {row.recordedGuests > row.expectedGuests && " · ověř počet rezervovaných hostů"}
                          <br/>
                          <Link href={`/domovni-kniha?stay=${encodeURIComponent(row.stay.id)}`}>Údaje hostů</Link>{" · "}
                          <Link href={`/dashboard?stay=${encodeURIComponent(row.stay.id)}#stay-${encodeURIComponent(row.stay.id)}`}>Upravit počet hostů</Link>
                        </small>
                      </span>
                      <label>
                        Další osvobození (mimo děti)
                        <input
                          name="exemptGuests"
                          type="number"
                          min="0"
                          max={row.stay.guests}
                          defaultValue={row.stay.taxExemptGuests ?? 0}
                        />
                      </label>
                      <FormSubmitButton
                        className="button secondary"
                        pendingText="Ukládám…"
                      >
                        Uložit
                      </FormSubmitButton>
                    </form>
                  ))}
                </div>
              ) : (
                <p className="tax-empty-month">
                  V tomto měsíci zatím není žádný zpoplatněný pobyt.
                </p>
              )}
              <div className="inline-actions">
                {report.rows.length > 0 && (
                  <Link
                    className="button secondary"
                    href={`/poplatky/export?month=${month}`}
                  >
                    Stáhnout Excel podklad
                  </Link>
                )}
                {!settlement?.reportedAt && (
                  <form action={markTaxSettlement}>
                    <input type="hidden" name="month" value={month} />
                    <input type="hidden" name="action" value="reported" />
                    <FormSubmitButton
                      className="button secondary"
                      pendingText="Ukládám…"
                    >
                      Označit ohlášení
                    </FormSubmitButton>
                  </form>
                )}
                {settlement?.reportedAt && (
                  <form action={clearTaxSettlementStatus}>
                    <input type="hidden" name="month" value={month} />
                    <input type="hidden" name="action" value="reported" />
                    <FormSubmitButton className="button secondary" pendingText="Vrácím…">
                      Vrátit ohlášení
                    </FormSubmitButton>
                  </form>
                )}
                {!paid && (
                  <form action={markTaxSettlement}>
                    <input type="hidden" name="month" value={month} />
                    <input type="hidden" name="action" value="paid" />
                    <FormSubmitButton pendingText="Ukládám…">
                      Označit platbu
                    </FormSubmitButton>
                  </form>
                )}
                {paid && (
                  <form action={clearTaxSettlementStatus}>
                    <input type="hidden" name="month" value={month} />
                    <input type="hidden" name="action" value="paid" />
                    <FormSubmitButton className="button secondary" pendingText="Vrácím…">
                      Vrátit platbu
                    </FormSubmitButton>
                  </form>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

function TaxStatusMenu({ label, tone, items, amount }: { label: string; tone: "warning" | "attention" | "success"; items: Array<[string, { total: number }]>; amount: number }) {
  return <details className={`tax-status-menu ${tone}`}><summary><span>{label}</span><strong>{amount.toLocaleString("cs-CZ")} Kč</strong><small>{items.length} {items.length === 1 ? "měsíc" : items.length < 5 ? "měsíce" : "měsíců"} · Rozbalit</small></summary><div>{items.length ? items.map(([month, report]) => <Link href={`#tax-${month}`} key={month}><span>{monthName.format(fromIso(`${month}-01`))}</span><strong>{report.total.toLocaleString("cs-CZ")} Kč</strong></Link>) : <p>Žádný měsíc v této skupině.</p>}</div></details>;
}
