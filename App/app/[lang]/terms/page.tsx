import type { Metadata } from "next";
import { DocPage, docMetadata, loadDoc } from "@/components/doc-page";
import { dict, isLang, type Lang } from "@/lib/i18n";

type Props = PageProps<"/[lang]/terms">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return docMetadata("terms", isLang(lang) ? lang : "en");
}

export default async function Page({ params }: Props) {
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  return (
    <>
      <DocPage lang={lang} doc={loadDoc("terms", lang)} indexLabel={dict(lang).docIndex} />
    </>
  );
}
