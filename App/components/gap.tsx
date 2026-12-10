import { pct } from "@/lib/i18n";

/** A signed gap with a small bar: how far a price sits from the close (bar caps at ±5%). */
export function Gap({ value, emphasis = false }: { value: number | null; emphasis?: boolean }) {
  if (value == null) return <span className="num text-mute">—</span>;
  const width = Math.min(Math.abs(value) / 5, 1) * 100;
  const near = Math.abs(value) < 0.5;
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`num ${emphasis ? "text-base font-medium" : "text-sm"} ${near ? "text-sol-green" : "text-paper"}`}>{pct(value)}</span>
      <span className="relative hidden h-1.5 w-16 rounded-full bg-line sm:block" aria-hidden>
        <span
          className={`absolute top-0 h-1.5 rounded-full ${near ? "bg-sol-green" : "bg-paper/70"}`}
          style={value >= 0 ? { left: "50%", width: `${width / 2}%` } : { right: "50%", width: `${width / 2}%` }}
        />
        <span className="absolute left-1/2 top-[-2px] h-2.5 w-px bg-mute" />
      </span>
    </span>
  );
}
