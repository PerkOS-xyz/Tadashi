import type { Metadata } from "next";
import { ClaimAgent } from "@/components/claim-agent";
import { dict, isLang, type Lang } from "@/lib/i18n";

type Props = PageProps<"/[lang]/agents/claim">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const t = dict(isLang(lang) ? lang : "en").claimAgent;
  // Reached only from an agent's link; nothing for a search engine.
  return { title: t.metaTitle, description: t.lead, robots: { index: false }, referrer: "no-referrer" };
}

/** Where a person adopts an AI agent that registered by itself (lib/agents/identity.ts). */
export default async function Page({ params }: Props) {
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const t = dict(lang).claimAgent;
  return (
    <main className="pb-16">
      <h1 className="mt-10 max-w-2xl font-display text-4xl font-bold leading-[1.12] sm:mt-16 sm:text-5xl">{t.title}</h1>
      <p className="mt-5 max-w-2xl text-lg text-mute">{t.lead}</p>
      <ClaimAgent copy={t} />
    </main>
  );
}
