import { BrandMark } from './Brand'

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm text-ink-2 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="flex gap-3">
          <BrandMark className="h-10 w-10 shrink-0" />
          <p className="max-w-sm">
            <span className="font-display text-lg text-ink">Wardline.</span>{' '}
            Public civic issue reporting with explainable duplicate detection,
            SLA tracking, and reversible merge/split moderation.
          </p>
        </div>
        <dl className="space-y-1 font-mono text-xs">
          <div>
            <dt className="inline text-ink-3">Engine </dt>
            <dd className="inline text-ink">Geo-bucket + text similarity</dd>
          </div>
          <div>
            <dt className="inline text-ink-3">Safety </dt>
            <dd className="inline">Immutable reports · full audit trail</dd>
          </div>
          <div>
            <dt className="inline text-ink-3">Workflow </dt>
            <dd className="inline">Auto-route · SLA clock · Merge/split</dd>
          </div>
        </dl>
        <p className="text-xs leading-relaxed">
          Prototype uses illustrative ward data stored locally in your browser.
          Every merge, split and status change is recorded chronologically so no
          resident report is ever silently discarded.
        </p>
      </div>
    </footer>
  )
}
