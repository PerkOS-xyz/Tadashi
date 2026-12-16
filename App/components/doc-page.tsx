import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { docHref, getDoc, type Doc, type DocLink, type DocSlug } from "@/lib/content/docs";
import { tadashiFee } from "@/lib/fees";
import { feePct, type Lang } from "@/lib/i18n";

/** The buy fee the server is running with, as the pages word it ("0.5%"). */
const fee = () => feePct(tadashiFee()?.bps ?? 50);

export const loadDoc = (slug: DocSlug, lang: Lang): Doc => getDoc(slug, lang, fee());

export function docMetadata(slug: DocSlug, lang: Lang): Metadata {
  const d = loadDoc(slug, lang);
  return {
    title: d.metaTitle,
    description: d.metaDesc,
    alternates: { canonical: `/${lang}/${slug}`, languages: { en: `/en/${slug}`, es: `/es/${slug}`, pt: `/pt/${slug}`, ja: `/ja/${slug}` } },
    openGraph: { title: d.metaTitle, description: d.metaDesc, url: `/${lang}/${slug}`, siteName: "Tadashi", type: "article" },
  };
}

const ACCENTS = ["var(--sol-green)", "var(--sol-magenta)", "var(--sol-blue)"];

function DocAnchor({ lang, link, className }: { lang: Lang; link: DocLink; className: string }) {
  const href = docHref(lang, link.href);
  if (href.startsWith("mailto:")) return <a href={href} className={className}>{link.label}</a>;
  if (href.startsWith("http")) return <a href={href} target="_blank" rel="noreferrer" className={className}>{link.label} <span aria-hidden>↗</span></a>;
  return <Link href={href} className={className}>{link.label} <span aria-hidden>→</span></Link>;
}

/** A long-form page: a numbered index on the side, then the sections. Used by How it works, Contact, Terms and the API page. `slots` adds something live after the text of a section, by its id. */
export function DocPage({ lang, doc, indexLabel, slots }: { lang: Lang; doc: Doc; indexLabel: string; slots?: Record<string, ReactNode> }) {
  return (
    <main className="pb-12">
      <header className="relative mt-10 max-w-3xl sm:mt-16">
        <div className="pointer-events-none absolute -left-24 -top-24 -z-10 h-72 w-72 rounded-full bg-sol-purple/20 blur-[120px]" aria-hidden />
        <p className="num inline-flex items-center gap-2 rounded-full border border-sol-purple/40 bg-sol-purple/10 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-purple-light">{doc.kicker}</p>
        <h1 className="mt-4 font-display text-4xl font-bold leading-[1.12] sm:text-5xl">{doc.title}</h1>
        <p className="mt-5 text-lg text-mute">{doc.lead}</p>
        {doc.updated && <p className="num mt-3 text-xs text-mute">{doc.updated}</p>}
        {doc.cta && (
          <div className="mt-7">
            <DocAnchor lang={lang} link={doc.cta} className="btn-shine inline-flex items-center gap-2 rounded-lg bg-sol-green px-5 py-3 text-base font-medium text-ink transition-[filter] hover:brightness-110" />
          </div>
        )}
      </header>

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-14">
        <nav aria-label={indexLabel} className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-xs uppercase tracking-wider text-mute">{indexLabel}</p>
          <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-1">
            {doc.sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="group flex gap-2.5 text-mute transition-colors hover:text-paper">
                  <span className="num text-xs leading-5 text-purple-light/70 group-hover:text-purple-light">{String(i + 1).padStart(2, "0")}</span>
                  <span>{s.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0 max-w-2xl space-y-14">
          {doc.sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-28">
              <p className="num text-xs text-purple-light">{String(i + 1).padStart(2, "0")}</p>
              <h2 className="mt-1 font-display text-2xl font-bold">{s.title}</h2>
              {s.body?.map((p) => (
                <p key={p} className="mt-4 leading-relaxed text-paper/90">{p}</p>
              ))}
              {slots?.[s.id]}
              {s.quote && (
                <blockquote className="mt-5 rounded-xl border border-line bg-panel/60 px-5 py-4 font-display text-lg leading-snug">
                  <span className="text-sol-green" aria-hidden>“</span>
                  {s.quote}
                  <span className="text-sol-green" aria-hidden>”</span>
                </blockquote>
              )}
              {s.code && (
                <pre tabIndex={0} className="num mt-5 overflow-x-auto rounded-xl border border-line bg-ink/60 px-4 py-4 text-[12.5px] leading-relaxed text-paper/90"><code>{s.code}</code></pre>
              )}
              {s.items && (
                <ul className="mt-5 space-y-3">
                  {s.items.map((it, k) => (
                    <li key={it.term} className="relative overflow-hidden rounded-xl border border-line bg-panel/60 py-4 pl-6 pr-5">
                      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: ACCENTS[k % ACCENTS.length] }} aria-hidden />
                      <p className="font-medium">{it.term}</p>
                      <p className="mt-1 text-sm leading-relaxed text-mute">{it.body}</p>
                      {it.link && <p className="mt-2 text-sm"><DocAnchor lang={lang} link={it.link} className="break-all text-sol-blue hover:underline" /></p>}
                    </li>
                  ))}
                </ul>
              )}
              {s.list && (
                <ul className="mt-4 space-y-2.5">
                  {s.list.map((x) => (
                    <li key={x} className="flex gap-3 leading-relaxed text-paper/90">
                      <span className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-sol-purple" aria-hidden />
                      <span>{x}</span>
                    </li>
                  ))}
                </ul>
              )}
              {s.note && <p className="mt-5 border-l-2 border-sol-magenta/60 pl-4 text-sm leading-relaxed text-mute">{s.note}</p>}
              {s.link && <p className="mt-4 text-sm"><DocAnchor lang={lang} link={s.link} className="text-sol-blue hover:underline" /></p>}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
