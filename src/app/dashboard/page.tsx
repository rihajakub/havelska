import Link from "next/link";
import { UpcomingStays } from "@/components/upcoming-stays";
import { syncAirbnbCalendar } from "@/app/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import { ArrowIcon, CalendarIcon, UsersIcon, WalletIcon, ShieldIcon, RefreshIcon } from "@/components/icons";
import { getAppData, getCheckInRegistrations } from "@/data/repository";
import { buildMonthlyTaxReports } from "@/domain/tax-report";
import type { Stay } from "@/domain/types";

export const dynamic = "force-dynamic";

const DAY_MS = 86_400_000;
const shortDate = new Intl.DateTimeFormat("cs-CZ", {
  day: "numeric",
  month: "short",
});
const weekday = new Intl.DateTimeFormat("cs-CZ", { weekday: "short" });
const monthName = new Intl.DateTimeFormat("cs-CZ", {
  month: "long",
  year: "numeric",
});
function fromIso(value: string) {
  return new Date(`${value}T12:00:00`);
}
function iso(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
function addDays(value: Date, count: number) {
  return new Date(value.getTime() + count * DAY_MS);
}
function monday(value: Date) {
  return addDays(value, 1 - (value.getDay() || 7));
}
function staysOn(stays: Stay[], day: Date) {
  const value = iso(day);
  return stays.filter((stay) => stay.checkIn <= value && stay.checkOut > value);
}
function departuresOn(stays: Stay[], day: Date) {
  const value = iso(day);
  return stays.filter((stay) => stay.checkOut === value);
}
function stayHref(id: string) {
  return `/dashboard?stay=${encodeURIComponent(id)}#stay-${encodeURIComponent(id)}`;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ stay?: string }> }) {
  const selectedStayId = (await searchParams).stay;
  const data = await getAppData();
  const stays = [...data.stays]
    .filter((stay) => stay.status !== "cancelled")
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const today = fromIso(iso(new Date()));
  const todayIso = iso(today);
  const start = monday(today);
  const weeks = Array.from({ length: 4 }, (_, index) =>
    addDays(start, index * 7),
  );
  let registrations: Awaited<ReturnType<typeof getCheckInRegistrations>> = [];
  let registrationError = "";
  try {
    registrations = await getCheckInRegistrations();
  } catch {
    registrationError = "Check-in odkazy se nepodařilo načíst. Zkus obnovit stránku.";
  }
  const registrationByStay = new Map(registrations.map(item => [item.stay.id, item]));
  const upcoming = stays.filter(stay => stay.checkOut >= todayIso);
  const waitingForGuest = upcoming.filter(stay => {
    const item = registrationByStay.get(stay.id);
    return !item?.registration.submittedAt || item.guests?.length !== stay.guests;
  }).length;
  const readyToReport = registrations.filter(
    item => item.registration.submittedAt && !item.registration.reportedAt,
  ).length;
  const currentMonth = todayIso.slice(0, 7);
  const previousMonth = iso(new Date(today.getFullYear(), today.getMonth() - 1, 1, 12)).slice(0, 7);
  const reports = buildMonthlyTaxReports(stays, registrations.map(item => ({
    stayId: item.stay.id, guests: item.guests, submittedAt: item.registration.submittedAt, expectedGuestCount: item.registration.expectedGuestCount,
  })));
  const settlements = new Map((data.taxSettlements ?? []).map(item => [item.month, item]));
  const taxMonths = [...new Set([previousMonth, currentMonth, ...reports.keys()])]
    .filter(month => month <= currentMonth && (month >= previousMonth || !settlements.get(month)?.reportedAt || !settlements.get(month)?.paidAt))
    .sort((a, b) => b.localeCompare(a));
  const taxDone = taxMonths.filter(month => month < currentMonth && reports.has(month)).every(month =>
    Boolean(settlements.get(month)?.reportedAt && settlements.get(month)?.paidAt));
  const recent = stays.filter(stay => stay.checkOut < todayIso && (stay.checkOut >= `${previousMonth}-01` || stay.id === selectedStayId)).reverse();
  const agendaDays = Array.from({ length: 28 }, (_, index) =>
    addDays(start, index),
  )
    .filter((day) => {
      const value = iso(day);
      return (
        value >= todayIso &&
        (value === todayIso ||
          staysOn(stays, day).length > 0 ||
          departuresOn(stays, day).length > 0)
      );
    })
    .slice(0, 12);

  return (
    <>
      <section className="dashboard-heading">
        <div>
          <h1>Rezervace</h1>
          <p>Check-in a evidence hostů na jednom místě.</p>
        </div>
        <div className="dashboard-sync" id="airbnb-sync">
          <form action={syncAirbnbCalendar}><FormSubmitButton className="button" pendingText="Synchronizuji…"><RefreshIcon width={18} height={18}/>Synchronizovat Airbnb</FormSubmitButton></form>
          <div className="dashboard-sync-status" role="status">
            {data.airbnbSync?.error ? <><strong className="sync-failed">Synchronizace se nezdařila</strong><small>{data.airbnbSync.error} Poslední načtené pobyty zůstaly zachované.</small></> : data.airbnbSync?.lastSuccessAt ? <><strong className="sync-done">✓ Synchronizováno {new Intl.DateTimeFormat("cs-CZ", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Prague" }).format(new Date(data.airbnbSync.lastSuccessAt))}</strong>{data.airbnbSync.reservations !== undefined && <small>Rezervací v Airbnb kalendáři: {data.airbnbSync.reservations}</small>}</> : <small>Poslední synchronizace zatím není evidovaná.</small>}
          </div>
        </div>
      </section>
      <nav className="dashboard-shortcuts" aria-label="Správa apartmánu">
        <Link href="#upcoming-stays"><span className="shortcut-icon"><CalendarIcon/></span><span className="shortcut-label">Čeká na check-in</span><strong>{registrationError ? "—" : waitingForGuest}</strong><small>Spravovat rezervace <ArrowIcon/></small></Link>
        <Link href="/domovni-kniha"><span className="shortcut-icon"><UsersIcon/></span><span className="shortcut-label">Domovní kniha</span><strong>{registrationError ? "—" : registrations.reduce((sum, item) => sum + (item.guests?.length ?? 0), 0)}</strong><small>Evidovaných hostů <ArrowIcon/></small></Link>
        <Link href="/poplatky"><span className="shortcut-icon"><WalletIcon/></span><span className="shortcut-label">Poplatky</span><strong className="shortcut-status">{registrationError ? "Neověřeno" : taxDone ? "Vyřízeno" : "K vyřízení"}</strong><small>Spravovat poplatky <ArrowIcon/></small></Link>
        <Link href="/cizinecka-policie"><span className="shortcut-icon"><ShieldIcon/></span><span className="shortcut-label">UbyPort</span><strong>{registrationError ? "—" : readyToReport}</strong><small>K ohlášení <ArrowIcon/></small></Link>
      </nav>
      <UpcomingStays stays={upcoming} archivedStays={recent} registrations={registrations} error={registrationError} selectedStayId={selectedStayId}/>
      <section className="dashboard-monthly-tax" aria-labelledby="monthly-tax-title">
        <div className="section-heading"><h2 id="monthly-tax-title">Poplatky z pobytu</h2><Link className="text-link" href="/poplatky">Všechny měsíce →</Link></div>
        <div className="dashboard-tax-months">
          {taxMonths.map(month => {
            const report = reports.get(month);
            const settlement = settlements.get(month);
            const due = new Date(`${month}-01T12:00:00`);
            due.setMonth(due.getMonth() + 1, 15);
            return <article className="dashboard-tax-month" key={month}>
              <div><h3>{monthName.format(fromIso(`${month}-01`))}</h3><small>{month === currentMonth ? "Průběžný měsíc" : `Splatnost ${shortDate.format(due)}`}</small></div>
              <strong>{registrationError ? "Údaje nedostupné" : `${(report?.total ?? 0).toLocaleString("cs-CZ")} Kč`}</strong>
              {report && !report.complete && <small className="tax-warning">Odhad · neúplné údaje hostů</small>}
              <div className="tax-mini-status"><span className={settlement?.reportedAt ? "done" : ""}>Hlášení {settlement?.reportedAt ? "✓" : "—"}</span><span className={settlement?.paidAt ? "done" : ""}>Platba {settlement?.paidAt ? "✓" : "—"}</span></div>
              <div className="reservation-links"><Link href={`/poplatky#tax-${month}`}>Spravovat měsíc →</Link>{report?.rows.length && !registrationError ? <Link href={`/poplatky/export?month=${month}`}>Excel podklad</Link> : null}</div>
            </article>;
          })}
        </div>
      </section>
      <section
        className="dashboard-calendar"
        id="calendar"
        aria-labelledby="dashboard-calendar-title"
      >
        <div className="section-heading">
          <div>
            <span className="eyebrow">Nejbližší 4 týdny</span>
            <h2 id="dashboard-calendar-title">Kalendář pobytů</h2>
          </div>
          <Link className="text-link" href="/pobyty">
            Celý kalendář <ArrowIcon />
          </Link>
        </div>
        <div className="calendar-scroll">
          <div className="dashboard-bubble-calendar">
            <div className="bubble-weekdays">
              {Array.from({ length: 7 }, (_, index) => (
                <span key={index}>{weekday.format(addDays(start, index))}</span>
              ))}
            </div>
            {weeks.map((weekStart) => (
              <DashboardWeek
                key={iso(weekStart)}
                weekStart={weekStart}
                stays={stays}
                today={today}
              />
            ))}
          </div>
        </div>
        <div className="mobile-calendar-agenda">
          {agendaDays.map((day) => {
            const matches = staysOn(stays, day);
            const departures = departuresOn(stays, day);
            const dayIso = iso(day);
            return (
              <div
                className={`agenda-day${matches.length ? " has-stay" : ""}${departures.length ? " has-departure" : ""}${dayIso === todayIso ? " today" : ""}`}
                key={`agenda-${dayIso}`}
              >
                <time>
                  {weekday.format(day)} · {shortDate.format(day)}
                </time>
                {matches.map((stay) => (
                  <Link href={stayHref(stay.id)} key={stay.id}>
                    {stay.source === "airbnb" ? "Airbnb" : "Pobyt"} ·{" "}
                    {stay.guests} hosté
                  </Link>
                ))}
                {departures.map((stay) => (
                  <Link
                    className="agenda-departure"
                    href={stayHref(stay.id)}
                    key={`${stay.id}-departure`}
                  >
                    Odjezd ráno · {stay.guests} hosté
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
        {!stays.length && (
          <div className="calendar-empty">
            <strong>Žádné pobyty v kalendáři</strong>
            <span>
              Synchronizuj Airbnb tlačítkem v horní části přehledu.
            </span>
          </div>
        )}
      </section>
      <section className="dashboard-tools">
        <Link href="/pruvodce"><strong>Průvodce pro hosty</strong><span>Upravit pravidla a informace o apartmánu</span></Link>
        <Link href="/guest-info" target="_blank"><strong>Veřejný průvodce</strong><span>Otevřít stránku pro hosty ↗</span></Link>
      </section>
    </>
  );
}

function DashboardWeek({
  weekStart,
  stays,
  today,
}: {
  weekStart: Date;
  stays: Stay[];
  today: Date;
}) {
  const days = Array.from({ length: 7 }, (_, index) =>
    addDays(weekStart, index),
  );
  const weekEndExclusive = addDays(weekStart, 7);
  const todayIso = iso(today);
  const bars = stays
    .filter(
      (stay) =>
        stay.checkIn < iso(weekEndExclusive) && stay.checkOut > iso(weekStart),
    )
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const laneEnds: string[] = [];
  const laidOut = bars.map((stay) => {
    const start = stay.checkIn > iso(weekStart) ? stay.checkIn : iso(weekStart);
    const end =
      stay.checkOut < iso(weekEndExclusive)
        ? stay.checkOut
        : iso(weekEndExclusive);
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = end;
    return {
      stay,
      lane,
      startColumn:
        Math.round((fromIso(start).getTime() - weekStart.getTime()) / DAY_MS) +
        1,
      endColumn:
        Math.round((fromIso(end).getTime() - weekStart.getTime()) / DAY_MS) + 1,
      startsHere: start === stay.checkIn,
      endsHere: end === stay.checkOut,
    };
  });
  const lanes = Math.max(1, laneEnds.length);
  return (
    <div
      className="dashboard-bubble-week"
      style={{ gridTemplateRows: `94px repeat(${lanes}, 34px)` }}
    >
      {days.map((day) => {
        const dayIso = iso(day);
        const departures = departuresOn(stays, day);
        return (
          <div
            className={`dashboard-bubble-day${dayIso < todayIso ? " past" : ""}${dayIso === todayIso ? " today" : ""}`}
            key={dayIso}
          >
            <time dateTime={dayIso}>{shortDate.format(day)}</time>
            {departures.map((stay) => (
              <Link
                className="dashboard-departure"
                href={stayHref(stay.id)}
                key={stay.id}
              >
                Odjezd ráno
              </Link>
            ))}
          </div>
        );
      })}
      {laidOut.map(
        ({ stay, lane, startColumn, endColumn, startsHere, endsHere }) => (
          <Link
            className={`dashboard-stay-bubble ${stay.source}${stay.checkOut < todayIso ? " completed" : ""}${startsHere ? " starts-here" : " continues-before"}${endsHere ? " ends-here" : " continues-after"}`}
            style={{
              gridColumn: `${startColumn} / ${endColumn}`,
              gridRow: lane + 2,
            }}
            href={stayHref(stay.id)}
            key={`${stay.id}-${iso(weekStart)}`}
          >
            <strong>{stay.source === "airbnb" ? "Airbnb" : "Pobyt"}</strong>
            <span>
              {stay.guests} {stay.guests === 1 ? "host" : "hosté"}
            </span>
          </Link>
        ),
      )}
    </div>
  );
}
