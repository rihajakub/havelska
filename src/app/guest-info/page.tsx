import Image from "next/image";
import "./guest-guide.css";
import Link from "next/link";
import { getGuestGuideContent } from "@/data/repository";
import { defaultGuestGuideContent } from "@/data/guest-guide-template";
import { buildVersion } from "@/lib/build-version";
import { CopyTextButton } from "@/components/copy-text-button";

const toParagraphs = (text: string) => text.split(/\n\s*\n/).filter(Boolean).map((paragraph) => <p key={paragraph}>{paragraph}</p>);

export const dynamic = "force-dynamic";

const equipment = [
  { icon: "🧺", name: "Washing machine", location: "In the bathroom." },
  { icon: "👕", name: "Drying rack", location: "Next to the washing machine in the bathroom." },
  { icon: "👔", name: "Ironing board", location: "Next to the washing machine in the bathroom." },
  { icon: "♨️", name: "Iron", location: "On top of the washing machine." },
  { icon: "💨", name: "Hairdryer", location: "Under the bathroom sink." },
  { icon: "🧹", name: "Vacuum cleaner", location: "In the hallway cupboard." },
  { icon: "🌀", name: "Fan" },
];

function PlaceCard({ href, name, detail, logo, logoAlt, mark }: { href: string; name: string; detail: string; logo?: string; logoAlt?: string; mark?: string }) {
  return <a href={href} target="_blank" rel="noreferrer">
    <span className="place-logo" aria-hidden={logo ? undefined : true}>
      {logo ? <Image src={logo} alt={logoAlt ?? `${name} logo`} width={112} height={72} /> : mark}
    </span>
    <span className="place-copy"><strong>{name}</strong><span>{detail}</span><small className="place-map-link">Open in Google Maps ↗</small></span>
  </a>;
}

export default async function GuestInfoPage() {
  const guide = await getGuestGuideContent();
  return <main className="guest-guide guest-guide-modern" lang="en">
    <header className="guest-guide-hero">
      <div className="guest-guide-hero-photo">
        <Image src="/images/quiet-2br-old-town-apartment.jpg" alt="The apartment kitchen and dining area" fill priority sizes="(min-width: 1200px) 720px, (min-width: 720px) 60vw, 100vw" />
      </div>
      <div className="guest-guide-hero-copy"><Link href="/" className="guest-guide-brand">HAVELSKÁ · PRAGUE OLD TOWN</Link><h1>{guide.title}</h1><p>{guide.subtitle}</p></div>
    </header>
    <div className="guest-guide-content">
      <section className="guide-at-a-glance" aria-label="Stay essentials">
        <a href="#keys"><span>Check-in &amp; keys</span><strong>From 16:00</strong></a>
        <a href="#checkout"><span>Check-out</span><strong>By 11:00</strong></a>
        <div id="wifi">
          <span>Wi-Fi network</span>
          <strong>{guide.wifiName}</strong>
          <small>Password: {guide.wifiPassword}</small>
          <CopyTextButton
            value={guide.wifiPassword}
            label="Copy password"
            successMessage="Password copied."
            errorMessage="Couldn’t copy. Select the password above to copy it manually."
            className="guide-copy-password"
          />
        </div>
        <a href="#help"><span>Need help?</span><strong>Contact us in Airbnb</strong></a>
      </section>
      <nav id="contents" className="guide-contents" aria-label="Guide contents">
        <strong>Guest guide</strong>
        <div>
          <a href="#house-rules"><span className="guide-nav-icon" aria-hidden="true">🏠</span>House rules</a>
          <a href="#keys"><span className="guide-nav-icon" aria-hidden="true">🔑</span>Check-in &amp; keys</a>
          <a href="#arrival"><span className="guide-nav-icon" aria-hidden="true">🚇</span>Transport</a>
          <a href="#wifi"><span className="guide-nav-icon" aria-hidden="true">📶</span>Wi-Fi</a>
          <a href="#equipment"><span className="guide-nav-icon" aria-hidden="true">🧺</span>Apartment essentials</a>
          <a href="#explore"><span className="guide-nav-icon" aria-hidden="true">🗺️</span>Explore Prague</a>
          <a href="#prague"><span className="guide-nav-icon" aria-hidden="true">📍</span>Food &amp; coffee</a>
          <a href="#checkout"><span className="guide-nav-icon" aria-hidden="true">✓</span>Check-out</a>
          <a href="#help"><span className="guide-nav-icon" aria-hidden="true">💬</span>Need help?</a>
        </div>
      </nav>

      <section id="house-rules" className="guide-house-rules">
        <h2>Make yourself at home</h2>
        {toParagraphs(guide.welcome.replace("Please read this guide at the beginning of your stay — it covers the practical details, house rules and a few local favourites.", ""))}
        <h3>A few important house rules</h3>
        <div className="house-rules-grid">
          <article><span aria-hidden="true" className="house-rule-icon">👟</span><div><h4>Shoes off indoors</h4><p>Please remove outdoor shoes when you enter the apartment to protect the wooden floors.</p></div></article>
          <article><span aria-hidden="true" className="house-rule-icon">🚭</span><div><h4>No smoking</h4><p>Smoking is prohibited in the apartment, on the gallery and in the building. Please smoke outside only.</p></div></article>
          <article><span aria-hidden="true" className="house-rule-icon">🤫</span><div><h4>Respect our neighbours</h4><p>Keep noise down, particularly in the evening and at night. This is a residential building.</p></div></article>
          <article><span aria-hidden="true" className="house-rule-icon">👥</span><div><h4>Register everyone</h4><p>Complete the online check-in for every guest, including children. Let us know through Airbnb if your group size changes.</p></div></article>
        </div>
        {guide.apartmentCare !== defaultGuestGuideContent.apartmentCare && toParagraphs(guide.apartmentCare)}
        <p className="guide-note"><strong>Please note:</strong> there is no lift in the building. Check-in is arranged in person via Airbnb.</p>
      </section>

      <section id="keys" className="guide-feature guide-feature-keys">

        <div>
          <h2><span className="guide-heading-icon" aria-hidden="true">🔑</span>Check-in &amp; keys</h2>
          <ol className="guide-arrival-steps">
            <li><strong>Find the address.</strong> Open the Airbnb conversation for your reservation and look for our arrival message.</li>
            <li><strong>Tell us when you’ll arrive.</strong> Send your estimated arrival time in the Airbnb chat. Check-in starts at 16:00.</li>
            <li><strong>Meet us for the keys.</strong> We’ll hand them over in person at the time we agree in the chat.</li>
          </ol>
          <p className="guide-note">The online check-in form registers your guest details. Please arrange the key handover separately in the Airbnb chat.</p>
          <p className="guide-note"><strong>No lift.</strong> There is no lift in the building.</p>
          <p className="guide-note">Need a different arrival or departure time? Message us in the Airbnb chat and we’ll do our best to help.</p>
          <p className="guide-note"><strong>Lost your keys or locked out?</strong> Message us in the Airbnb chat.</p>
          {guide.keys.trim() !== defaultGuestGuideContent.keys && toParagraphs(guide.keys)}
          <a className="guide-back" href="#contents">↑ Back to contents</a>
        </div>
      </section>

      <section id="arrival" className="guide-feature guide-feature-arrival">
        <div><h2><span className="guide-heading-icon" aria-hidden="true">🚇</span>Getting to the apartment</h2>{toParagraphs(guide.arrival)}
          <p className="guide-note"><strong>Airport tip:</strong> take trolleybus 59 to Nádraží Veleslavín and change to metro line A towards the city centre. Můstek is close to the apartment. Check your route and the current fare before leaving.</p>
          <p className="guide-note"><strong>Tickets:</strong> validate your paper ticket or activate your mobile ticket before boarding or entering the metro paid area. Keep it until the end of your journey.</p>
          <div className="guide-links guide-links-transport">
            <a href="https://pid.cz/en/travel-information/airport-and-stations/" target="_blank" rel="noreferrer">Airport &amp; station connections ↗</a>
            <a href="https://pid.cz/en/tickets-and-fare/how-to-buy-ticket/" target="_blank" rel="noreferrer">Tickets and validation ↗</a>
            <a href="https://idos.cz/en/" target="_blank" rel="noreferrer">Plan a route with IDOS ↗</a>
            <a href="https://www.dpp.cz/en" target="_blank" rel="noreferrer">Prague public transport ↗</a>
            <a href="https://apps.apple.com/cz/app/pid-l%C3%ADta%C4%8Dka/id983071129" target="_blank" rel="noreferrer">PID Lítačka for iPhone ↗</a>
            <a href="https://play.google.com/store/apps/details?id=cz.dpp.praguepublictransport" target="_blank" rel="noreferrer">PID Lítačka for Android ↗</a>
            <a href="https://www.uber.com/" target="_blank" rel="noreferrer">Uber ↗</a><a href="https://bolt.eu/" target="_blank" rel="noreferrer">Bolt ↗</a>
          </div>
        </div>
      </section>

      <section id="home" className="guide-section guide-section-home"><div><h2><span className="guide-heading-icon" aria-hidden="true">🛋️</span>Useful things at home</h2>
        <div className="guide-grid guide-grid-vivid">

          <article><h3><span className="guide-sub-icon" aria-hidden="true">🏠</span>Care for the flat</h3><p>Our wooden floors and shared residential building need a little care. Please follow the <a href="#house-rules">house rules</a> and contact us in Airbnb if anything needs attention.</p></article>
          <article><h3><span className="guide-sub-icon" aria-hidden="true">♨️</span>Heating, water & power</h3>{toParagraphs(guide.utilities)}<p className="guide-note">If Wi-Fi, water, heating or electricity stops working, please contact us in the Airbnb chat rather than trying to fix it yourself.</p></article>
          <article><h3><span className="guide-sub-icon" aria-hidden="true">♻️</span>Waste & recycling</h3>{toParagraphs(guide.recycling.replace("Waste and recycling bins are on the ground floor, through the wooden door and to the right.", "The bins are on the ground floor, beyond the green door marked in the photo below."))}</article>
          <article className="guide-wide guide-bins"><div><h3><span className="guide-sub-icon" aria-hidden="true">🗑️</span>Finding the bins</h3><p>Use the green door marked in the photo. The bins are just beyond it on the ground floor.</p></div><Image src="/images/guide/waste-bins.jpeg" alt="Green door leading to the waste and recycling bins" width={1576} height={2100}/></article>
          <article id="equipment" className="guide-wide">

            <h3><span className="guide-sub-icon" aria-hidden="true">🧺</span>Coffee, laundry &amp; appliances</h3>
            {toParagraphs(guide.appliances
              .replace(/The oven has an Aqua Clean function\.\s*/gi, "")
              .replace(/A drying rack is in the bedroom and another one is in the hallway\.\s*/gi, ""))}
            <ul className="guide-equipment" aria-label="Available in the apartment">
              {equipment.map(item => (
                <li key={item.name}>
                  <span className="equipment-pictogram" aria-hidden="true">{item.icon}</span>
                  <div><strong>{item.name}</strong>{item.location && <small>{item.location}</small>}</div>
                </li>
              ))}
            </ul>
          </article>
          <article className="guide-wide guide-oven-manual"><h3><span className="guide-sub-icon" aria-hidden="true">♨️</span>Oven</h3><p>For cooking modes and operating instructions, please see the Gorenje BO635E11 manual. If you need help, contact us in the Airbnb chat.</p><div className="guide-links"><a href="https://www.manualypdf.cz/gorenje/bo635e11/manu%C3%A1l" target="_blank" rel="noreferrer">Open oven manual ↗</a></div></article>
        </div>
        <details className="technical-gallery"><summary>Utility locations · water, gas & electricity</summary><div><h3 id="technical-gallery-title">Water, gas & electricity</h3><p>Please contact us first whenever possible. These photos are here to identify the right place quickly in an emergency.</p></div><div className="technical-photo-grid"><figure className="technical-water-access"><Image src="/images/guide/water-access.jpg" alt="Access point to the water shut-off under the kitchen cabinet" width={3024} height={4032}/><figcaption><strong>Water shut-off</strong><span>Behind the framed access area under the kitchen cabinet.</span></figcaption></figure><figure><Image src="/images/guide/water-meter.jpg" alt="Water meter detail" width={4032} height={3024}/><figcaption><strong>Water meter</strong><span>The meter confirms you are at the water shut-off.</span></figcaption></figure><figure><Image src="/images/guide/gas-shutoff.jpg" alt="Yellow gas shut-off valve" width={3024} height={4032}/><figcaption><strong>GAS</strong></figcaption></figure><figure className="technical-electrical"><Image src="/images/guide/electrical-cabinets.jpg" alt="Electrical cabinets in the corridor" width={3024} height={4032}/><Image src="/images/guide/main-breaker.jpg" alt="Main electrical breaker inside the cabinet" width={3024} height={4032}/><figcaption><strong>ELECTRICITY</strong></figcaption></figure></div></details>
      <a className="guide-back" href="#contents">↑ Back to contents</a></div></section>

      <section id="explore" className="guide-feature guide-explore">
        <h2><span className="guide-heading-icon" aria-hidden="true">🗺️</span>Explore Prague from Havelská</h2>
        <p>The apartment is in the Old Town, so you can start exploring on foot. Here are a few ideas for your first day and longer stays.</p>
        <div className="guide-explore-grid">
          <article>
            <h3>Your first walk</h3>
            <ol>
              <li><a href="https://prague.eu/en/objevujte/old-town-square-staromestske-namesti" target="_blank" rel="noreferrer">Old Town Square</a> – the Astronomical Clock and historic centre.</li>
              <li><a href="https://prague.eu/en/objevujte/charles-bridge-karluv-most/" target="_blank" rel="noreferrer">Charles Bridge</a> – cross the Vltava towards the Lesser Town.</li>
              <li><a href="https://prague.eu/en/objevujte/prague-castle-prazsky-hrad/" target="_blank" rel="noreferrer">Prague Castle</a> – courtyards, cathedral and views over the city.</li>
            </ol>
            <a href="https://prague.eu/en/home/discover/one-day-in-prague-you-wont-want-to-leave/" target="_blank" rel="noreferrer">Official one-day itinerary ↗</a>
          </article>
          <article>
            <h3>With children or for a rainy day</h3>
            <ul>
              <li><a href="https://prague.eu/en/objevujte/national-technical-museum-narodni-technicke-muzeum/" target="_blank" rel="noreferrer">National Technical Museum</a> – transport, technology and a great indoor option.</li>
              <li><a href="https://prague.eu/en/objevujte/prague-zoo-zoologicka-zahrada-hl-m-prahy/" target="_blank" rel="noreferrer">Prague Zoo</a> – a full-day family outing.</li>
              <li><a href="https://prague.eu/en/objevujte/royal-game-reserve-stromovka/" target="_blank" rel="noreferrer">Stromovka</a> – a large park for a stroll and playground stops.</li>
            </ul>
            <a href="https://prague.eu/en/kids/" target="_blank" rel="noreferrer">More ideas for families ↗</a>
          </article>
          <article>
            <h3>More time in Prague?</h3>
            <p>Explore the Lesser Town, Kampa island and Petřín, or spend an afternoon in a neighbourhood beyond the Old Town. Check the official visitor guide for opening hours and seasonal events.</p>
            <a href="https://prague.eu/en/home/discover/weekend-in-prague-treasures-at-every-turn/" target="_blank" rel="noreferrer">Official weekend itinerary ↗</a>
          </article>
          <article>
            <h3>Money &amp; practical information</h3>
            <p>The local currency is the Czech koruna (CZK). Compare exchange rates and fees before exchanging money, and keep an eye on your belongings in busy places.</p>
            <p>For city maps, attraction tickets and local advice, visit the official visitor centre near Můstek.</p>
            <a href="https://prague.eu/en/objevujte/prague-visitor-centre-na-mustku/" target="_blank" rel="noreferrer">Prague Visitor Centre ↗</a>
          </article>
        </div>
        <a className="guide-back" href="#contents">↑ Back to contents</a>
      </section>

      <section id="prague" className="guide-feature guide-feature-prague"><div><h2><span className="guide-heading-icon" aria-hidden="true">📍</span>A few Prague favourites</h2>{toParagraphs(guide.pragueTips)}
        <div className="prague-photo-pair prague-photo-single"><figure><Image src="/images/guide/prague-day.jpg" alt="View across Prague from a hilltop" width={1920} height={1440}/><figcaption>A bright Prague afternoon</figcaption></figure></div>
        <div className="place-group"><h3><span className="guide-sub-icon" aria-hidden="true">🍽️</span>Czech food & beer</h3><div className="place-list">
          <PlaceCard href="https://maps.app.goo.gl/VFqsydwB8UWBYAjE6" name="Havelská Koruna" detail="A self-service restaurant serving Czech classics, soups and dumplings. A straightforward choice for a traditional lunch." mark="HK" />
          <PlaceCard href="https://maps.app.goo.gl/3Puq6eo9sGxnXUjJ6" name="Pivovar Národní" detail="A brewery restaurant serving its own Czech Lion beer and Czech dishes, with a courtyard beer garden." mark="P" />
          <PlaceCard href="https://maps.app.goo.gl/pvWZkhmHzmu3LNYR9" name="Pilsnerka Národní" detail="A Czech pub on Národní for draught Pilsner Urquell and a casual meal." mark="PN" />
          <PlaceCard href="https://www.google.com/maps/search/?api=1&amp;query=U%20Pinkas%C5%AF%20Jungmannovo%20n%C3%A1m%C4%9Bst%C3%AD%2016%20Prague" name="U Pinkasů" detail="Traditional Czech dishes and Pilsner Urquell in a historic pub. A good choice for a first Czech dinner." mark="UP" />
          <PlaceCard href="https://www.google.com/maps/search/?api=1&amp;query=Lok%C3%A1l%20Dlouh%C3%A1%C3%A1%C3%A1%20Dlouh%C3%A1%2033%20Prague" name="Lokál Dlouhááá" detail="A lively Czech pub for classic home-style food and tank beer. Book ahead for an evening visit." mark="LD" />
          <PlaceCard href="https://www.google.com/maps/search/?api=1&amp;query=Kant%C3%BDna%20Politick%C3%BDch%20v%C4%9Bz%C5%88%C5%AF%205%20Prague" name="Kantýna" detail="A butcher-shop restaurant focused on meat, with a counter-service dining experience. A good pick for meat lovers." mark="K" />
        </div></div>
        <div className="place-group"><h3><span className="guide-sub-icon" aria-hidden="true">☕</span>Coffee & something sweet</h3><div className="place-list">
          <PlaceCard href="https://goo.gl/maps/hm2fr5MRwjGmrfj26" name="Café Louvre" detail="A historic café for breakfast, coffee, cakes and a relaxed sit-down meal." logo="/images/places/cafe-louvre.jpeg" />
          <PlaceCard href="https://goo.gl/maps/NYR3HbTxazzF22Xu5" name="Café Slavia" detail="A historic riverside café with breakfast, Czech and international dishes, desserts and views towards the National Theatre." mark="S" />
          <PlaceCard href="https://goo.gl/maps/LZeB18KphsvNaSKS9" name="Krusta" detail="An artisan bakery and bistro for bread, sweet and savoury pastries, and a quick bite." mark="K" />
          <PlaceCard href="https://goo.gl/maps/LNshEWKgYsoY6Jcj9" name="Au Gourmand" detail="A French-style café and pâtisserie for coffee, cakes and pastries in Dlouhá Street." mark="AG" />
          <PlaceCard href="https://www.google.com/maps/search/?api=1&amp;query=Cukr%C3%A1%C5%99%20Sk%C3%A1la%20Dlouh%C3%A1%2039%20Prague" name="Cukrář Skála" detail="Czech-style cakes and pastries with a modern twist. Visit the Dlouhá branch for its signature kremrole cream rolls." mark="CS" />
        </div></div>
        <div className="place-group"><h3><span className="guide-sub-icon" aria-hidden="true">🛒</span>Groceries nearby</h3><div className="place-list">
          <PlaceCard href="https://goo.gl/maps/RwqKW5QApKjnHzbf8" name="Lidl" detail="Everyday groceries, bread, fruit, vegetables and basic household supplies." logo="/images/places/lidl.webp" />
          <PlaceCard href="https://maps.app.goo.gl/1YAYpHqzaQFsdt358" name="Tesco" detail="A supermarket for a full grocery shop, drinks, snacks and household essentials." logo="/images/places/tesco.png" />
          <PlaceCard href="https://goo.gl/maps/xb7cZLZuZjEQr9oJ6" name="Albert" detail="A supermarket for everyday food, fresh produce, bakery items and drinks." logo="/images/places/albert.png" />
          <PlaceCard href="https://goo.gl/maps/ffV91LZz43ji1duh6" name="BILLA" detail="A supermarket for groceries, fresh produce, bread and snacks for your stay." logo="/images/places/billa.webp" />
          <PlaceCard href="https://goo.gl/maps/YYG6b1mMbKYt5jrf8" name="Delmart" detail="A food shop for groceries, deli products and something convenient to take away." logo="/images/places/delmart.jpg" />
        </div></div>
        <div className="guide-links"><a href="https://www.youtube.com/@HONESTGUIDE/videos" target="_blank" rel="noreferrer">More local tips from Honest Guide ↗</a></div>
      <a className="guide-back" href="#contents">↑ Back to contents</a></div></section>

      <section id="checkout" className="guide-feature guide-feature-checkout">

        <div>
          <h2><span className="guide-heading-icon" aria-hidden="true">✓</span>Before you leave</h2>
          <p><strong>Check-out is by 11:00.</strong></p>
          <ul className="guide-checklist" aria-label="Departure checklist">
            <li><span className="departure-pictogram" aria-hidden="true">💡</span><div><strong>Turn off the lights</strong></div></li>
            <li><span className="departure-pictogram" aria-hidden="true">🔌</span><div><strong>Unplug chargers and portable appliances</strong><small>Leave the fridge and other fixed appliances plugged in.</small></div></li>
            <li><span className="departure-pictogram" aria-hidden="true">🪟</span><div><strong>Close the windows</strong></div></li>
            <li><span className="departure-pictogram" aria-hidden="true">🔒</span><div><strong>Lock the apartment door behind you</strong></div></li>
            <li className="guide-checklist-keys"><span className="departure-pictogram" aria-hidden="true">🔑</span><div><strong>Then drop the keys in the mailbox</strong><small>Use the mailbox we showed you when we handed over the keys.</small></div></li>
          </ul>
          <a className="guide-back" href="#contents">↑ Back to contents</a>
        </div>
      </section>
      <section id="help" className="guide-help"><div className="guide-help-copy"><h2><span className="guide-heading-icon" aria-hidden="true">💬</span>We&apos;re here to help.</h2>{toParagraphs(guide.help.replace(/\s*In an emergency[\s\S]*$/i, ""))}</div><div className="emergency-list" aria-label="Emergency telephone numbers"><a href="tel:112"><strong>112</strong><small>European emergency number</small></a><a href="tel:158"><strong>158</strong><small>Police</small></a><a href="tel:155"><strong>155</strong><small>Ambulance</small></a><a href="tel:150"><strong>150</strong><small>Fire brigade</small></a><a className="guide-back" href="#contents">↑ Back to contents</a></div></section>
      <footer className="guest-guide-footer"><span>Havelská Apartment · Guest guide</span><small aria-label={`Page version ${buildVersion}`}>Version {buildVersion}</small></footer>
    </div>
  </main>;
}
