import { Link } from '@tanstack/react-router'
import { Moon, Sun, User } from 'lucide-react'
import { useState } from 'react'
import { useCivicStore } from '../lib/store'
import { useTheme } from '../lib/theme'
import { AccountModal } from './AccountModal'
import { Wordmark } from './Brand'

export function SiteHeader() {
  const { theme, toggle } = useTheme()
  const { pendingReviewCount, auth } = useCivicStore()
  const [accountOpen, setAccountOpen] = useState(false)

  const nav = [
    { to: '/report', label: 'Report issue' },
    { to: '/safety', label: 'Road safety' },
    { to: '/staff', label: 'Staff desk', badge: pendingReviewCount },
    { to: '/rules', label: 'How & SLA rules' },
  ] as const

  const displayName = auth.user?.name || auth.user?.username

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-5 sm:px-6">
          <Link
            to="/"
            className="shrink-0 rounded-sm"
            aria-label="Wardline Civic Desk home"
          >
            <Wordmark />
          </Link>
          <nav
            aria-label="Primary"
            className="ml-auto flex items-center gap-1 overflow-x-auto text-sm font-medium"
          >
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
                activeProps={{
                  className: 'bg-brand-tint !text-brand font-semibold',
                }}
              >
                {item.label}
                {'badge' in item && item.badge > 0 && (
                  <span
                    title={`${item.badge} possible duplicate${item.badge === 1 ? '' : 's'} awaiting review`}
                    className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 font-mono text-[10px] font-semibold text-white"
                  >
                    {item.badge}
                    <span className="sr-only"> items awaiting review</span>
                  </span>
                )}
              </Link>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setAccountOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-card px-3 text-xs font-semibold text-ink transition-colors hover:border-brand hover:text-brand"
          >
            <User className="h-3.5 w-3.5 text-brand" />
            <span className="hidden sm:inline">
              {auth.authenticated ? displayName : 'Sign in'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggle}
            aria-label={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-card text-brand transition-transform hover:rotate-12 active:scale-90"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      <AccountModal open={accountOpen} onClose={() => setAccountOpen(false)} />
    </>
  )
}
