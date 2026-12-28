import { Lock, LogIn } from 'lucide-react'
import { useState } from 'react'
import { useCivicStore } from '../lib/store'

export function StaffLogin({
  title = 'Staff sign-in required',
  subtitle = 'Resident names, contact details, duplicate moderation, status updates, and rule changes are protected on the server.',
}: {
  title?: string
  subtitle?: string
}) {
  const { login, loginDemo } = useCivicStore()
  const [username, setUsername] = useState('staff')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    const res = await login(username, password)
    setSubmitting(false)
    if (!res.ok) {
      setError(res.error || 'Invalid credentials')
    }
  }

  const handleDemoLogin = async () => {
    setDemoLoading(true)
    setError('')
    const res = await loginDemo()
    setDemoLoading(false)
    if (!res.ok) {
      setError(res.error || 'Demo sign-in failed')
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-line bg-card p-7 shadow-sm"
      >
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-tint text-brand">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
              Municipal Access
            </p>
            <h1 className="font-display text-2xl">{title}</h1>
          </div>
        </div>

        <p className="text-sm text-ink-2">{subtitle}</p>

        <div className="space-y-3">
          <label className="block text-xs font-semibold text-ink-2">
            Staff username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              className="mt-1 w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
            />
          </label>
          <label className="block text-xs font-semibold text-ink-2">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="Enter staff password"
              required
              className="mt-1 w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
            />
          </label>
        </div>

        {error && (
          <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || demoLoading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:text-[#0e1312]"
        >
          <LogIn className="h-4 w-4" />
          {submitting ? 'Signing in…' : 'Sign in as admin'}
        </button>

        <div className="relative flex items-center py-0.5">
          <span className="h-px flex-1 bg-line" />
          <span className="px-3 font-mono text-[10px] uppercase tracking-wider text-ink-3">
            or preview
          </span>
          <span className="h-px flex-1 bg-line" />
        </div>

        <button
          type="button"
          disabled={submitting || demoLoading}
          onClick={() => void handleDemoLogin()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-brand/40 bg-brand-tint/60 px-5 py-2.5 text-sm font-semibold text-brand transition-colors hover:bg-brand-tint disabled:opacity-50"
        >
          {demoLoading ? 'Opening demo…' : 'Try as demo staff (sample data only)'}
        </button>

        <p className="rounded-xl border border-dashed border-line bg-paper px-3.5 py-2.5 font-mono text-[10px] text-ink-2">
          Demo data is stored on a shared server. Only the admin account can
          restore sample data before a judging round.
        </p>
      </form>
    </div>
  )
}
