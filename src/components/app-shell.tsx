"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BookIcon, CalendarIcon, UsersIcon, WalletIcon, ShieldIcon } from "./icons";
import { logout } from "@/app/actions";

const desktopLinks = [
  { href: "/dashboard", label: "Rezervace", Icon: CalendarIcon },
  { href: "/domovni-kniha", label: "Domovní kniha", Icon: UsersIcon },
  { href: "/domovni-kniha?report=waiting", label: "UbyPort", Icon: ShieldIcon },
  { href: "/poplatky", label: "Poplatky", Icon: WalletIcon },
  { href: "/pruvodce", label: "Průvodce", Icon: BookIcon },
];
const mobileLinks = desktopLinks.map(link => ({
  ...link, label: link.href === "/domovni-kniha" ? "Hosté" : link.label,
}));

function NavLinks({ mobile, pathname, report = false }: { mobile: boolean; pathname: string; report?: boolean }) {
  const active = (href: string) => href.includes("?") ? pathname === "/domovni-kniha" && report : href === "/domovni-kniha" ? pathname === href && !report : pathname === href || pathname.startsWith(`${href}/`) || (href === "/dashboard" && pathname.startsWith("/pobyty"));
  return (mobile ? mobileLinks : desktopLinks).map(({ href, label, Icon }) => <Link className={active(href) ? "active" : ""} href={href} key={href} aria-current={active(href) ? "page" : undefined}><Icon/><span>{label}</span></Link>);
}
function FilteredNavLinks({ mobile, pathname }: { mobile: boolean; pathname: string }) {
  const search = useSearchParams();
  return <NavLinks mobile={mobile} pathname={pathname} report={search.get("report") === "waiting"}/>;
}

export function AppShell({ children, buildVersion }: { children: React.ReactNode; buildVersion: string }) {
  const pathname = usePathname();
  if (pathname === "/" || pathname === "/login" || pathname.startsWith("/guest-info") || pathname.startsWith("/check-in/")) return <>{children}</>;
  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" href="/dashboard">
          <span className="brand-logo"><Image src="/images/prague-castle-icon.png" alt="Pražský hrad" width={44} height={44} priority/></span>
          <span><strong>Havelská</strong><small>správa apartmánu</small></span>
        </Link>
        <nav className="topbar-nav" aria-label="Hlavní navigace">
          <Suspense fallback={<NavLinks mobile={false} pathname={pathname}/>}><FilteredNavLinks mobile={false} pathname={pathname}/></Suspense>
        </nav>
        <div className="topbar-status"><span className="dev-chip" title={`Nasazená verze: ${buildVersion}`}>{buildVersion}</span><form action={logout}><button className="logout-button" type="submit">Odhlásit</button></form></div>
      </header>
      <main className="page">{children}</main>
      <nav className="bottom-nav" aria-label="Hlavní navigace">
        <Suspense fallback={<NavLinks mobile pathname={pathname}/>}><FilteredNavLinks mobile pathname={pathname}/></Suspense>
      </nav>
    </div>
  );
}
