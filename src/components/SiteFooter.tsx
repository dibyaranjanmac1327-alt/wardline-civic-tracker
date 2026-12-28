import { BrandMark } from './Brand'

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm text-ink-2 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="flex gap-3">
          <BrandMark className="h-10 w-10 shrink-0" />
          <p className="max-w-sm">
            <span className="font-display text-lg text-ink">Wardline.</span>{' '}
            Public civic issue reporting with server-side duplicate checks,
            department deadlines, and staff moderation.
          </p>
        </div>
        <dl className="space-y-1 font-mono text-xs">
          <div>
            <dt className="inline text-ink-3">Storage </dt>
            <dd className="inline text-ink">Shared server database</dd>
          </div>
          <div>
            <dt className="inline text-ink-3">Access </dt>
            <dd className="inline">Staff login required for personal details</dd>
          </div>
        </dl>
        <p className="text-xs leading-relaxed">
          Demo data is stored on a shared server. Residents and municipal staff
          see the same live queue across devices, while names and contact info
          stay hidden from public pages.
        </p>
      </div>
    </footer>
  )
}
