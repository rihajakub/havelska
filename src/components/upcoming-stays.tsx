import { headers } from "next/headers";
import Link from "next/link";
import { updateGuests } from "@/app/actions";
import { CopyCheckInLinkButton } from "./copy-checkin-link-button";
import { FormSubmitButton } from "./form-submit-button";
import type { getCheckInRegistrations } from "@/data/repository";
import { LOCAL_TAX_RATE, summarizeTaxGuests } from "@/domain/tax-report";
import { splitStayNightsByMonth } from "@/domain/tax";
import type { Stay } from "@/domain/types";

type RegistrationItem = Awaited<ReturnType<typeof getCheckInRegistrations>>[number];

const date = new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric" });
const monthName = new Intl.DateTimeFormat("cs-CZ", { month: "long", year: "numeric" });
const formatDate = (value: string) => date.format(new Date(`${value}T12:00:00`));

export async function UpcomingStays({ stays, archivedStays = [], registrations, error, selectedStayId }: {
  stays: Stay[];
  archivedStays?: Stay[];
  registrations: RegistrationItem[];
  error: string;
  selectedStayId?: string;
}) {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const origin = host ? `${requestHeaders.get("x-forwarded-proto") ?? "https"}://${host}` : "";
  const byStay = new Map(registrations.map(item => [item.stay.id, item]));
  const renderStay = (stay: Stay, archived = false) => (
    <ReservationCard key={stay.id} stay={stay} item={byStay.get(stay.id)} origin={origin} error={error} archived={archived}/>
  );
  return (
    <section className="dashboard-stays" id="upcoming-stays" aria-labelledby="upcoming-title">
      <div className="section-heading">
        <div><h2 id="upcoming-title">Rezervace a check-in</h2><p className="section-copy">Potvrď počet všech hostů včetně dětí a zkopíruj odkaz do Airbnb.</p></div>
        <Link className="text-link" href="/domovni-kniha">Domovní kniha →</Link>
      </div>
      {error && <p role="alert" className="tax-warning">{error}</p>}
      <div className="dashboard-stay-list">{stays.slice(0, 5).map(stay => renderStay(stay))}</div>
      {!stays.length && <p>Žádný aktuální ani budoucí pobyt.</p>}
      {stays.length > 5 && <details className="reservation-more" open={stays.slice(5).some(stay => stay.id === selectedStayId) || undefined}>
        <summary>Další budoucí rezervace ({stays.length - 5})</summary>
        <div className="dashboard-stay-list">{stays.slice(5).map(stay => renderStay(stay))}</div>
      </details>}
      {archivedStays.length > 0 && <details className="reservation-more" open={archivedStays.some(stay => stay.id === selectedStayId) || undefined}>
        <summary>Ukončené pobyty ({archivedStays.length})</summary>
        <div className="dashboard-stay-list">{archivedStays.map(stay => renderStay(stay, true))}</div>
      </details>}
      <Link className="text-link reservation-archive-link" href="/pobyty">Celý kalendář a archiv rezervací →</Link>
    </section>
  );
}

function ReservationCard({ stay, item, origin, error, archived }: {
  stay: Stay; item?: RegistrationItem; origin: string; error: string; archived: boolean;
}) {
  const confirmed = stay.source === "manual" || Boolean(stay.guestCountManuallySet);
  const completed = item?.guests?.length ?? 0;
  const expected = item?.registration.expectedGuestCount ?? stay.guests;
  const linkedCountMatches = expected === stay.guests;
  const complete = Boolean(item?.registration.submittedAt && completed === stay.guests && linkedCountMatches);
  const counts = summarizeTaxGuests(stay, item?.guests, item?.registration);
  const monthNights = [...splitStayNightsByMonth(stay)];
  const amount = monthNights.reduce((sum, [, nights]) => sum + nights * counts.chargeableGuests * LOCAL_TAX_RATE, 0);
  const stayId = encodeURIComponent(stay.id);
  const proposedCount = Math.max(counts.expectedGuests, completed);
  const canEdit = !error && proposedCount <= 4;
  return (
    <article className="dashboard-stay-card reservation-card" id={`stay-${stayId}`}>
      <div className="reservation-heading">
        <div>
          <strong className="reservation-dates">{formatDate(stay.checkIn)} – {formatDate(stay.checkOut)}</strong>
          <h3>{stay.guestName || (stay.source === "airbnb" ? "Airbnb rezervace" : "Ruční pobyt")}</h3>
        </div>
        <span className={`status-pill ${complete ? "success" : "waiting"}`}>
          {complete ? "✓ Check-in hotový" : item ? `Check-in ${completed}/${counts.expectedGuests}` : archived ? "Chybí údaje" : "Bez odkazu"}
        </span>
      </div>
      <div className="reservation-controls">
        <form action={updateGuests} className="guest-count-form" key={`${stay.id}-${stay.guests}-${expected}-${completed}`}>
          <input type="hidden" name="stayId" value={stay.id}/>
          {!item && !archived && <input type="hidden" name="createLink" value="yes"/>}
          <label><span>Hosté celkem</span><select name="guests" defaultValue={proposedCount} disabled={!canEdit}>
            {[1, 2, 3, 4].filter(count => count >= completed).map(count => <option key={count} value={count}>{count}</option>)}
          </select></label>
          <FormSubmitButton className={`button ${!item && !archived ? "" : "secondary"}`} disabled={!canEdit} pendingText="Ukládám…">
            {!item && !archived ? "Potvrdit a vytvořit odkaz" : confirmed && linkedCountMatches ? "Uložit počet" : "Potvrdit počet"}
          </FormSubmitButton>
        </form>
        {item && confirmed && linkedCountMatches && !archived && origin && <CopyCheckInLinkButton value={`${origin}/check-in/${item.token}`}/>}
      </div>
      <div className="reservation-meta">
        <span className={confirmed && linkedCountMatches ? "reservation-confirmed" : "tax-warning"}>
          {confirmed && linkedCountMatches ? "✓ Počet potvrzen" : "Ověř počet hostů"}
          {!linkedCountMatches && ` · odkaz je na ${expected}`}
        </span>
        <span>{item?.registration.reportedAt ? "✓ UbyPort odeslán" : complete ? "UbyPort čeká" : ""}</span>
      </div>
      <div className="reservation-tax">
        <div><strong>{amount.toLocaleString("cs-CZ")} Kč</strong><small>{counts.complete ? "Poplatek za pobyt" : "Odhad za pobyt"}</small></div>
        <div>
          <span>{counts.knownAdults} dospělí · {counts.automaticMinors} dětí</span>
          {counts.missingAges > 0 && <small>U {counts.missingAges} hostů chybí datum narození</small>}
          {counts.recordedGuests !== stay.guests && item?.registration.submittedAt && <small>Počet v rezervaci: {stay.guests} · zkontroluj podle knihy</small>}
          {counts.recordedGuests > stay.guests && <small>Více evidovaných hostů než v rezervaci</small>}
          {counts.manualExemptions > 0 && <small>Další osvobození: {counts.manualExemptions}</small>}
        </div>
      </div>
      <nav className="reservation-links" aria-label="Detail rezervace">
        <Link href={`/domovni-kniha?stay=${stayId}`}>Údaje hostů ({completed})</Link>
        {monthNights.map(([month]) => <Link key={month} href={`/poplatky#tax-${month}`}>Poplatek za {monthName.format(new Date(`${month}-01T12:00:00`))}</Link>)}
      </nav>
    </article>
  );
}
