import Link from "next/link";
import { PrintPageButton } from "@/components/print-page-button";
import { getCheckInRegistrations, guestListRevision } from "@/data/repository";
import { ageOn } from "@/domain/tax-report";
import { markReported } from "@/app/actions";
import { GuestRowActions } from "@/components/guest-row-actions";
import { FormSubmitButton } from "@/components/form-submit-button";

export const dynamic = "force-dynamic";

const date = new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" });
const dateTime = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Prague" });
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

function displayDate(value: string) {
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) ? date.format(parsed) : "Neznámé datum";
}

function overlapsMonth(checkIn: string, checkOut: string, month: string) {
  const start = `${month}-01`;
  const next = new Date(`${start}T12:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return checkIn < next.toISOString().slice(0, 10) && checkOut > start;
}

export default async function HouseBookPage({ searchParams }: { searchParams: Promise<{ month?: string; stay?: string; report?: string }> }) {
  const query = await searchParams;
  const month = query.month && monthPattern.test(query.month) ? query.month : "";
  const stayId = query.stay ?? "";
  const awaitingReport = query.report === "waiting";
  const registrations = (await getCheckInRegistrations())
    .filter((item) => item.guests !== undefined && (!stayId || item.stay.id === stayId))
    .filter(item => !awaitingReport || Boolean(item.registration.submittedAt && !item.registration.reportedAt))
    .map((item) => ({ ...item, checkIn: item.registration.submittedCheckIn ?? item.stay.checkIn, checkOut: item.registration.submittedCheckOut ?? item.stay.checkOut }))
    .filter((item) => !month || overlapsMonth(item.checkIn, item.checkOut, month))
    .sort((a, b) => b.checkIn.localeCompare(a.checkIn));
  const exportQuery = new URLSearchParams();
  if (month) exportQuery.set("month", month);
  if (stayId) exportQuery.set("stay", stayId);
  if (awaitingReport) exportQuery.set("report", "waiting");
  const guestCount = registrations.reduce((sum, item) => sum + (item.guests?.length ?? 0), 0);

  return <>
    <section className="page-heading house-book-heading">
      <div><span className="eyebrow">Trvalá evidence hostů</span><h1>{awaitingReport ? "Hlášení do UbyPortu" : "Domovní kniha"}</h1><p>{awaitingReport ? "Přepiš údaje do UbyPortu a označ odeslání přímo zde." : "Všichni evidovaní hosté a stav ohlášení."}</p></div>
      <div className="house-book-actions print-hide"><Link className="button secondary" href={stayId ? `/dashboard?stay=${encodeURIComponent(stayId)}#stay-${encodeURIComponent(stayId)}` : "/dashboard#upcoming-stays"}>Zpět na rezervace</Link><Link className="button secondary" href={`/domovni-kniha/export?${exportQuery}`}>Stáhnout CSV</Link><PrintPageButton/></div>
    </section>
    <nav className="inline-actions print-hide"><Link className={`button ${awaitingReport ? "secondary" : ""}`} href="/domovni-kniha">Všichni hosté</Link><Link className={`button ${awaitingReport ? "" : "secondary"}`} href="/domovni-kniha?report=waiting">Čeká na hlášení</Link></nav>
    <section className="house-book-summary"><div><strong>{registrations.length}</strong><span>evidovaných pobytů</span></div><div><strong>{guestCount}</strong><span>uložených hostů</span></div><div><strong>{registrations.filter((item) => item.registration.reportedAt).length}</strong><span>pobytů odesláno do UbyPortu</span></div></section>
    <form className="house-book-filter print-hide" method="get">{stayId && <input type="hidden" name="stay" value={stayId}/>}{awaitingReport && <input type="hidden" name="report" value="waiting"/>}<label><span>Kalendářní měsíc</span><input defaultValue={month} name="month" type="month"/></label><button className="button secondary" type="submit">Filtrovat</button>{(month || stayId) && <Link href="/domovni-kniha">Všechny záznamy</Link>}</form>
    {registrations.length === 0 ? <section className="empty"><h2>{awaitingReport ? "Žádné dokončené hlášení nečeká na odeslání" : stayId ? "Tento pobyt zatím nemá uložené údaje" : month ? "V tomto měsíci nejsou uložené záznamy" : "Domovní kniha je zatím prázdná"}</h2><p>Jakmile host odešle online check-in, jeho údaje se automaticky objeví zde.</p></section> : <div className="house-book-list">{registrations.map((item) => <article className="house-book-stay" key={item.registration.id}>
      <header><div><span className="eyebrow">Pobyt</span><h2>{displayDate(item.checkIn)}–{displayDate(item.checkOut)}</h2><p>{item.guests?.length ?? 0} z {item.registration.expectedGuestCount ?? item.stay.guests} hostů · {item.registration.submittedAt ? "check-in dokončen" : "průběžně uloženo"}</p></div><span className={`reporting-state ${item.registration.reportedAt ? "reported" : item.registration.submittedAt ? "ready" : "waiting"}`}>{item.registration.reportedAt ? "UbyPort odeslán" : item.registration.submittedAt ? "Čeká na UbyPort" : "Neúplný check-in"}</span></header>
      {item.registration.reportCorrectionRequired && <p className="guest-correction-warning">Údaje byly změněny po ohlášení. Zkontroluj a oprav původní hlášení v UbyPortu.</p>}
      {!item.registration.submittedAt && <p className="guest-correction-info">Zbývá doplnit {Math.max(0, (item.registration.expectedGuestCount ?? item.stay.guests) - (item.guests?.length ?? 0))} z celkem {item.registration.expectedGuestCount ?? item.stay.guests} hostů. Pro doplnění použij původní check-in odkaz.</p>}
      <div className="house-book-table-wrap"><table className="house-book-table"><thead><tr><th>Host</th><th>Narození / občanství</th><th>Doklad / vízum</th><th>Bydliště</th><th>Účel pobytu</th><th className="house-book-action-cell print-hide" scope="col">Akce</th></tr></thead><tbody>{item.guests?.map((guest, index) => <tr key={`${item.registration.id}-${index}`}><td><strong>{guest.firstName} {guest.lastName}</strong><GuestRowActions key={`${item.registration.id}-${guestListRevision(item.registration)}-${index}`} placement="mobile" guest={guest} index={index} registrationId={item.registration.id} revision={guestListRevision(item.registration)} reported={Boolean(item.registration.reportedAt || item.registration.reportCorrectionRequired)}/></td><td>{displayDate(guest.birthDate)}<small>{guest.nationality}{ageOn(guest.birthDate, item.checkIn) < 18 ? " · dítě do 18 let" : ""}</small></td><td>{guest.travelDocumentType}<small>{guest.travelDocumentNumber}{guest.visaOrResidence ? ` · ${guest.visaOrResidence}` : ""}</small></td><td>{guest.foreignAddress}</td><td>{guest.purposeOfStay}</td><td className="house-book-action-cell print-hide"><GuestRowActions key={`${item.registration.id}-${guestListRevision(item.registration)}-${index}`} guest={guest} index={index} registrationId={item.registration.id} revision={guestListRevision(item.registration)} reported={Boolean(item.registration.reportedAt || item.registration.reportCorrectionRequired)}/></td></tr>)}</tbody></table></div>
      <footer><span>Uloženo: {item.registration.submittedAt ? dateTime.format(new Date(item.registration.submittedAt)) : "průběžný záznam"}</span><div className="inline-actions print-hide"><Link href={`/dashboard?stay=${encodeURIComponent(item.stay.id)}#stay-${encodeURIComponent(item.stay.id)}`}>Upravit počet hostů →</Link>{item.registration.submittedAt && !item.registration.reportedAt && <form action={markReported}><input type="hidden" name="registrationId" value={item.registration.id}/><input type="hidden" name="stayId" value={item.stay.id}/><FormSubmitButton className="button secondary" pendingText="Ukládám…">Označit odeslání do UbyPortu</FormSubmitButton></form>}</div></footer>
    </article>)}</div>}
    <section className="notice house-book-note print-hide"><strong>Ochrana údajů</strong><span>Údaje hostů zůstávají v databázi zašifrované. CSV nebo PDF ukládej pouze na bezpečné místo a jen po nezbytnou dobu.</span></section>
  </>;
}
