import { Dashboard } from "@/components/dashboard";
import { isLang, type Lang } from "@/lib/i18n";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export default async function AppPage({ params }: PageProps<"/[lang]/app">) {
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const tickers = SOLANA_STOCKS.map((s) => s.ticker);
  return (
    <main className="py-10 sm:py-14">
      <Dashboard lang={lang} tickers={tickers} />
    </main>
  );
}
