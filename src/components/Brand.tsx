/** Wardline mark: two overlapping report pins converging into one clean civic pin. */
export function BrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="var(--brand)" />
      <circle cx="22" cy="24" r="9.5" fill="#5eead4" fillOpacity="0.45" />
      <circle cx="42" cy="24" r="9.5" fill="#fbbf24" fillOpacity="0.82" />
      <path
        d="M32 14c-8.28 0-15 6.56-15 14.66C17 39.8 32 52.5 32 52.5s15-12.7 15-23.84C47 20.56 40.28 14 32 14Z"
        fill="var(--card)"
      />
      <circle cx="32" cy="29" r="5.2" fill="var(--brand)" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark />
      <span className="leading-none">
        <span className="block font-display text-[1.45rem] font-extrabold tracking-[-0.03em] text-ink">
          Wardline
        </span>
        <span className="block font-mono text-[0.58rem] font-medium uppercase tracking-[0.22em] text-brand">
          Civic Desk
        </span>
      </span>
    </span>
  )
}
