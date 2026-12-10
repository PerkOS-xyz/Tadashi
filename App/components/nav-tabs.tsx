"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Market | Dashboard, with the current one highlighted. */
export function NavTabs({ lang, labels }: { lang: string; labels: { market: string; dashboard: string } }) {
  const path = usePathname() ?? "";
  const onDash = path.startsWith(`/${lang}/app`);
  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded px-3 py-1 text-sm transition-colors duration-150 ${active ? "bg-paper text-ink" : "text-mute hover:text-paper"}`}
    >
      {label}
    </Link>
  );
  return (
    <nav className="hidden rounded-md border border-line p-0.5 md:flex" aria-label="Sections">
      {tab(`/${lang}`, labels.market, !onDash)}
      {tab(`/${lang}/app`, labels.dashboard, onDash)}
    </nav>
  );
}
