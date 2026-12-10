import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shippori_Mincho, Instrument_Sans, IBM_Plex_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import "../globals.css";
import { ConnectButton } from "@/components/connect-button";
import { LangSwitch } from "@/components/lang-switch";
import { NavTabs } from "@/components/nav-tabs";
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
    alternates: { languages: { en: "/en", es: "/es" } },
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
              <NavTabs lang={lang} labels={{ market: t.navMarket, dashboard: t.navDashboard }} />
            </Suspense>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <ConnectButton lang={lang} copy={{ connect: t.connect, dashboard: t.myDashboard, disconnect: t.disconnect }} />
              <Suspense fallback={<span className="h-7 w-[74px] rounded-md border border-line" aria-hidden />}><LangSwitch lang={lang} /></Suspense>
            </div>
          </div>
        </header>
        <div className="mx-auto w-full max-w-6xl flex-1 px-5">{children}</div>
        <footer className="mt-16 border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-col gap-1 px-5 py-6 text-xs text-mute sm:flex-row sm:justify-between">
            <span>{t.footerNfa} {t.footerUs}</span>
            <span>{t.footerData} · Tadashi · Stock Tokens · Built by PerkOS</span>
          </div>
        </footer>
        <WalletIsland />
      </body>
    </html>
  );
}
