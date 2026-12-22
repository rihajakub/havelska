"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { BookIcon, CalendarIcon, UsersIcon, WalletIcon } from "./icons";
import { logout } from "@/app/actions";

const desktopLinks = [
  { href: "/dashboard", label: "Rezervace", Icon: CalendarIcon },
  { href: "/domovni-kniha", label: "Hosté a hlášení", Icon: UsersIcon },
  { href: "/poplatky", label: "Poplatky", Icon: WalletIcon },
  { href: "/pruvodce", label: "Průvodce", Icon: BookIcon },
];
const mobileLinks = desktopLinks.map(link => ({
  ...link, label: link.href === "/domovni-kniha" ? "Hosté" : link.label,
}));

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
          {desktopLinks.map(({ href, label, Icon }) => <Link className={pathname === href || pathname.startsWith(`${href}/`) ? "active" : ""} href={href} key={href}><Icon/><span>{label}</span></Link>)}
        </nav>
        <div className="topbar-status"><span className="dev-chip" title={`Nasazená verze: ${buildVersion}`}>Provoz · {buildVersion}</span><form action={logout}><button className="logout-button" type="submit">Odhlásit</button></form></div>
      </header>
      <main className="page">{children}</main>
      <nav className="bottom-nav" aria-label="Hlavní navigace">
        {mobileLinks.map(({ href, label, Icon }) => (
          <Link className={pathname === href || pathname.startsWith(`${href}/`) ? "active" : ""} href={href} key={href}><Icon/><span>{label}</span></Link>
        ))}
      </nav>
    </div>
  );
}
