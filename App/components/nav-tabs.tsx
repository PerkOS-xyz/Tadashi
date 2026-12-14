"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Market | Dashboard | How it works, with the current one highlighted. */
export function NavTabs({ lang, labels }: { lang: string; labels: { market: string; dashboard: string; how: string } }) {
  const path = usePathname() ?? "";
  const onDash = path.startsWith(`/${lang}/app`);
  const onHow = path.startsWith(`/${lang}/how`);
  // Contact and Terms belong to no tab.
  const onMarket = !onDash && !onHow && !/^\/[a-z]{2}\/(contact|terms|developers)(\/|$)/.test(path);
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
      {tab(`/${lang}`, labels.market, onMarket)}
      {tab(`/${lang}/app`, labels.dashboard, onDash)}
      {tab(`/${lang}/how`, labels.how, onHow)}
    </nav>
  );
}

/** On phones the tabs live in a bar at the bottom of the screen, where a thumb reaches them. */
export function MobileNav({ lang, labels }: { lang: string; labels: { market: string; dashboard: string; how: string } }) {
  const path = usePathname() ?? "";
  const onDash = path.startsWith(`/${lang}/app`);
  const onHow = path.startsWith(`/${lang}/how`);
  // Contact and Terms belong to no tab.
  const onMarket = !onDash && !onHow && !/^\/[a-z]{2}\/(contact|terms|developers)(\/|$)/.test(path);
  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex-1 rounded-lg py-2.5 text-center text-sm font-medium transition-colors ${active ? "bg-paper text-ink" : "text-mute hover:text-paper"}`}
    >
      {label}
    </Link>
  );
  return (
    <>
      <div className="h-20 md:hidden" aria-hidden />
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-line bg-ink/85 px-4 pt-2 backdrop-blur-xl md:hidden"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
        aria-label="Sections"
      >
        {tab(`/${lang}`, labels.market, onMarket)}
        {tab(`/${lang}/app`, labels.dashboard, onDash)}
        {tab(`/${lang}/how`, labels.how, onHow)}
      </nav>
    </>
  );
}
