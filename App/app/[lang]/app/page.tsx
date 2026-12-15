import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard";
import { TrackView } from "@/components/track";
import { dict, isLang, type Lang } from "@/lib/i18n";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export async function generateMetadata({ params }: PageProps<"/[lang]/app">): Promise<Metadata> {
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const t = dict(lang);
  return {
    title: t.dashMetaTitle,
    description: t.dashMetaDesc,
    alternates: { canonical: `/${lang}/app`, languages: { en: "/en/app", es: "/es/app", pt: "/pt/app", ja: "/ja/app" } },
    openGraph: { title: t.dashMetaTitle, description: t.dashMetaDesc, url: `/${lang}/app`, siteName: "Tadashi", type: "website" },
    twitter: { card: "summary_large_image", title: t.dashMetaTitle, description: t.dashMetaDesc },
  };
}

export default async function AppPage({ params }: PageProps<"/[lang]/app">) {
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const tickers = SOLANA_STOCKS.map((s) => s.ticker);
  return (
    <main className="py-10 sm:py-14">
      <TrackView event="visit_dashboard" />
      <Dashboard lang={lang} tickers={tickers} />
    </main>
  );
}
