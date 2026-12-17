import { MotionRoot } from "@/components/motion-root";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shippori_Mincho, Instrument_Sans, IBM_Plex_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import "../globals.css";
import { CommandPalette } from "@/components/command-palette";
import { Aun } from "@/components/aun";
import { WEB_MCP_SCRIPT } from "@/lib/agents/web-mcp";
import { ConnectButton } from "@/components/connect-button";
import { LangSwitch } from "@/components/lang-switch";
import { MobileNav, NavTabs } from "@/components/nav-tabs";
import { WalletIsland } from "@/components/wallet-island";
import { dict, isLang, LANGS } from "@/lib/i18n";

const display = Shippori_Mincho({ variable: "--font-display", weight: ["500", "700"], subsets: ["latin"] });
const body = Instrument_Sans({ variable: "--font-body", subsets: ["latin"] });
const num = IBM_Plex_Mono({ variable: "--font-num", weight: ["400", "500"], subsets: ["latin"] });

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const t = dict(isLang(lang) ? lang : "en");
  return {
    metadataBase: new URL("https://www.tadashi.app"),
    title: "Tadashi 正 · Stock Tokens · Built by PerkOS",
    description: t.metaDescription,
    alternates: { languages: { en: "/en", es: "/es", pt: "/pt", ja: "/ja" } },
  };
}

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export default async function LangLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = dict(lang);
  return (
    <html lang={lang} className={`${display.variable} ${body.variable} ${num.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <script dangerouslySetInnerHTML={{ __html: WEB_MCP_SCRIPT }} />
        <header className="sticky top-0 z-40 border-b border-line bg-ink/70 backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4">
            <Link href={`/${lang}`} className="flex min-w-0 items-center gap-2 sm:gap-3" aria-label="Tadashi">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/tadashi-seal.svg" alt="" width={40} height={40} className="h-9 w-9 shrink-0 sm:h-10 sm:w-10" />
              <span className="min-w-0 leading-tight">
                <span className="block font-display text-lg font-bold">Tadashi</span>
                <span className="block text-[10px] text-mute sm:text-xs">{t.tagline} · {t.builtBy}</span>
              </span>
            </Link>
            <Suspense fallback={null}>
              <NavTabs lang={lang} labels={{ market: t.navMarket, dashboard: t.navDashboard, how: t.navHow, api: t.navApi }} />
            </Suspense>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <Suspense fallback={null}>
                <CommandPalette
                  lang={lang}
                  labels={{ open: t.palOpen, placeholder: t.palPlaceholder, stocks: t.palStocks, actions: t.palActions, dashboard: t.navDashboard, market: t.navMarket, how: t.navHow, language: t.palLanguage, empty: t.palEmpty }}
                />
              </Suspense>
              <ConnectButton lang={lang} copy={{ connect: t.connect, dashboard: t.myDashboard, disconnect: t.disconnect }} />
              <Suspense fallback={<span className="h-7 w-[74px] rounded-md border border-line" aria-hidden />}><LangSwitch lang={lang} /></Suspense>
            </div>
          </div>
        </header>
        <div className="mx-auto w-full max-w-6xl flex-1 px-5"><MotionRoot>{children}</MotionRoot></div>
        <footer className="relative mt-20 border-t border-line">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sol-purple/60 to-transparent" aria-hidden />
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-5 sm:grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/tadashi-seal.svg" alt="" width={36} height={36} className="h-9 w-9" />
                <span className="leading-tight">
                  <span className="block font-display text-lg font-bold">Tadashi</span>
                  <span className="block text-xs text-mute">Stock Tokens · Built by PerkOS</span>
                </span>
              </div>
              <p className="mt-4 max-w-sm text-xs text-mute">{t.footerNfa} {t.footerUs}</p>
            </div>
            <nav className="text-sm" aria-label="Footer">
              <p className="text-xs uppercase tracking-wider text-mute">Tadashi</p>
              <ul className="mt-3 space-y-2">
                <li><Link href={`/${lang}`} className="hover:text-purple-light">{t.navMarket}</Link></li>
                <li><Link href={`/${lang}/app`} className="hover:text-purple-light">{t.navDashboard}</Link></li>
              </ul>
            </nav>
            <nav className="text-sm" aria-label={t.footerHelp}>
              <p className="text-xs uppercase tracking-wider text-mute">{t.footerHelp}</p>
              <ul className="mt-3 space-y-2">
                <li><Link href={`/${lang}/how`} className="hover:text-purple-light">{t.navHow}</Link></li>
                <li><Link href={`/${lang}/developers`} className="hover:text-purple-light">{t.navApi}</Link></li>
                <li><Link href={`/${lang}/contact`} className="hover:text-purple-light">{t.navContact}</Link></li>
                <li><Link href={`/${lang}/terms`} className="hover:text-purple-light">{t.navTerms}</Link></li>
                <li><a href="https://github.com/PerkOS-xyz/Tadashi" target="_blank" rel="noreferrer" className="hover:text-purple-light">GitHub ↗</a></li>
              </ul>
            </nav>
            <div className="text-sm">
              <p className="text-xs uppercase tracking-wider text-mute">{t.footerDataTitle}</p>
              <ul className="mt-3 space-y-2 text-mute">
                <li>CoinGecko · {t.footerDataPrices}</li>
                <li>Powered by Jupiter · {t.footerDataQuotes}</li>
                <li>Solana · {t.footerDataChain}</li>
              </ul>
            </div>
          </div>
        </footer>
        <Suspense fallback={null}>
          <MobileNav lang={lang} labels={{ market: t.navMarket, dashboard: t.navDashboard, how: t.navHow, api: t.navApi }} />
          <Suspense fallback={null}><Aun lang={lang} /></Suspense>
        </Suspense>
        <WalletIsland />
      </body>
    </html>
  );
}
