"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LANGS } from "@/lib/i18n";

/** EN | ES | PT | JA that keeps you on the same page, and remembers the choice. */
export function LangSwitch({ lang }: { lang: string }) {
  const path = usePathname() ?? `/${lang}`;
  const rest = path.replace(/^\/(en|es|pt|ja)(?=\/|$)/, "");
  return (
    <nav className="flex rounded-md border border-line p-0.5 text-xs" aria-label="Language">
      {LANGS.map((l) => (
        <Link
          key={l}
          href={`/${l}${rest}`}
          onClick={() => { document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; }}
          aria-current={l === lang ? "true" : undefined}
          className={`rounded px-2 py-1 uppercase sm:px-2.5 tracking-wider transition-colors duration-150 ${l === lang ? "bg-paper text-ink" : "text-mute hover:text-paper"}`}
        >
          {l}
        </Link>
      ))}
    </nav>
  );
}
