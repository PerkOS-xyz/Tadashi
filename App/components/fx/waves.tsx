/** Silk light waves behind the hero: brand gradient strokes drifting slowly (still with reduced motion). */
export function Waves({ className = "" }: { className?: string }) {
  const lines = Array.from({ length: 22 }, (_, i) => i);
  return (
    <svg className={`waves pointer-events-none ${className}`} viewBox="0 0 1440 520" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="wv" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9945FF" stopOpacity="0" />
          <stop offset="0.35" stopColor="#9945FF" stopOpacity="0.9" />
          <stop offset="0.7" stopColor="#5FA4D6" stopOpacity="0.75" />
          <stop offset="1" stopColor="#14F195" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="wv-fade" cx="50%" cy="55%" r="60%">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id="wv-mask">
          <rect width="1440" height="520" fill="url(#wv-fade)" />
        </mask>
      </defs>
      <g mask="url(#wv-mask)" fill="none" stroke="url(#wv)">
        {lines.map((i) => {
          const y = 260 + i * 8;
          const a = 120 + i * 6;
          return (
            <path
              key={i}
              strokeWidth={i % 4 === 0 ? 1.4 : 0.7}
              strokeOpacity={0.35 + (i % 5) * 0.13}
              d={`M -40 ${y} C 300 ${y - a}, 560 ${y + a * 0.9}, 860 ${y - a * 0.3} S 1300 ${y - a * 0.8}, 1500 ${y - 40}`}
            />
          );
        })}
      </g>
    </svg>
  );
}
