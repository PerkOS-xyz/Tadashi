import type { Metadata } from "next";
import { DocPage, docMetadata, loadDoc } from "@/components/doc-page";
import { TrackView } from "@/components/track";
import { dict, isLang, type Lang } from "@/lib/i18n";

type Props = PageProps<"/[lang]/how">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return docMetadata("how", isLang(lang) ? lang : "en");
}

export default async function Page({ params }: Props) {
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  return (
    <>
      <TrackView event="visit_how" />
      <DocPage lang={lang} doc={loadDoc("how", lang)} indexLabel={dict(lang).docIndex} />
    </>
  );
}
