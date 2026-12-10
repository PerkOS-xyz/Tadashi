import { pct } from "@/lib/i18n";

/** A price move: green up, red down, muted when flat. */
export function Move({ value, className = "" }: { value: number | null; className?: string }) {
  if (value == null) return <span className={`num text-mute ${className}`}>—</span>;
  const color = value > 0.05 ? "text-sol-green" : value < -0.05 ? "text-down" : "text-mute";
  return <span className={`num ${color} ${className}`}>{value > 0.05 ? "▲" : value < -0.05 ? "▼" : ""} {pct(value)}</span>;
}
