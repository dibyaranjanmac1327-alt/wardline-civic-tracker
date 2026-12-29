import { Lock, LogIn, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useCivicStore } from '../lib/store'

export function AuthCard({
  defaultRole = 'resident',
  allowDemoStaff = false,
  title,
  subtitle,
  onSuccess,
}: {
  defaultRole?: 'resident' | 'staff'
  allowDemoStaff?: boolean
  title?: string
  subtitle?: string
  onSuccess?: () => void
}) {
  const { login, register, loginDemo } = useCivicStore()
  const [mode, setMode] = useState<'signin' | 'register'>('signin')
  const [role, setRole] = useState<'resident' | 'staff'>(defaultRole)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [showForgot, setShowForgot] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    const res =
      mode === 'register'
        ? await register({ name, email, password, role, remember })
        : await login(email, password, remember)
    setSubmitting(false)
    if (!res.ok) {
      setError(res.error || 'Authentication failed')
      return
    }
    onSuccess?.()
  }

  const handleDemoLogin = async () => {
    setDemoLoading(true)
    setError('')
    const res = await loginDemo()
    setDemoLoading(false)
    if (!res.ok) {
      setError(res.error || 'Demo sign-in failed')
      return
    }
    onSuccess?.()
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-4 rounded-2xl border border-line bg-card p-6 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand">
          <Lock className="h-5 w-5" />
        </div>
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
            Wardline Account
          </p>
          <h2 className="font-display text-2xl leading-tight">
            {title ?? (mode === 'register' ? 'Create account' : 'Sign in')}
          </h2>
        </div>
      </div>

      {subtitle && <p className="text-sm text-ink-2">{subtitle}</p>}

      {/* Mode tabs */}
      <div
        className="grid grid-cols-2 rounded-full border border-line bg-paper p-1 text-xs font-semibold"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signin'}
          onClick={() => {
            setMode('signin')
            setError('')
          }}
          className={`rounded-full py-1.5 transition-colors ${
            mode === 'signin'
              ? 'bg-brand text-white dark:text-[#0e1312]'
              : 'text-ink-2 hover:text-ink'
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          onClick={() => {
            setMode('register')
            setError('')
          }}
          className={`rounded-full py-1.5 transition-colors ${
            mode === 'register'
              ? 'bg-brand text-white dark:text-[#0e1312]'
              : 'text-ink-2 hover:text-ink'
          }`}
        >
          Create account
        </button>
      </div>

      <div className="space-y-3">
        {mode === 'register' && (
          <>
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-ink-2">
                Account type
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                {(['resident', 'staff'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`rounded-xl border px-3 py-2 capitalize transition-colors ${
                      role === r
                        ? 'border-brand bg-brand-tint text-brand'
                        : 'border-line bg-paper text-ink-2 hover:text-ink'
                    }`}
                  >
                    {r === 'resident' ? 'Resident' : 'Municipal staff'}
                  </button>
                ))}
              </div>
            </div>

            <label className="block text-xs font-semibold text-ink-2">
              Your name
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                placeholder="e.g. Dibya Ranjan"
                required
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
              />
            </label>
          </>
        )}

        <label className="block text-xs font-semibold text-ink-2">
          Email or username
          <input
            type="text"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            placeholder={
              mode === 'register' ? 'you@example.com' : 'Email or username'
            }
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
            autoComplete={
              mode === 'register' ? 'new-password' : 'current-password'
            }
            placeholder={
              mode === 'register'
                ? 'Choose a password (min 6 characters)'
                : 'Enter your password'
            }
            minLength={mode === 'register' ? 6 : 1}
            required
            className="mt-1 w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
          />
        </label>

        <div className="flex items-center justify-between gap-2 text-xs text-ink-2">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border-line accent-brand"
            />
            Keep me signed in (30 days)
          </label>
          {mode === 'signin' && (
            <button
              type="button"
              onClick={() => setShowForgot((v) => !v)}
              className="shrink-0 font-semibold text-brand hover:underline"
            >
              Forgot password?
            </button>
          )}
        </div>

        {mode === 'signin' && showForgot && (
          <p className="rounded-xl border border-brand/25 bg-brand-tint/45 px-3 py-2.5 text-xs text-ink-2">
            Passwords are securely hashed and can’t be emailed automatically.
            Ask the admin (or email{' '}
            <a
              href="mailto:dibyaranjan1327@gmail.com"
              className="font-semibold text-brand hover:underline"
            >
              dibyaranjan1327@gmail.com
            </a>
            ) to reset your password from{' '}
            <strong className="text-ink">Staff desk → Accounts</strong>.
          </p>
        )}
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
        {mode === 'register' ? (
          <UserPlus className="h-4 w-4" />
        ) : (
          <LogIn className="h-4 w-4" />
        )}
        {submitting
          ? 'Please wait…'
          : mode === 'register'
            ? `Create ${role} account`
            : 'Sign in'}
      </button>

      {allowDemoStaff && (
        <>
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
            {demoLoading
              ? 'Opening demo…'
              : 'Try as demo staff (sample data only)'}
          </button>
        </>
      )}

      <p className="rounded-xl border border-dashed border-line bg-paper px-3.5 py-2.5 font-mono text-[10px] text-ink-2">
        Demo data is stored on a shared server. Passwords are stored hashed on
        the server and never saved in browser storage.
      </p>
    </form>
  )
}

export function StaffLogin({
  title = 'Staff sign-in required',
  subtitle = 'Sign in or create a staff account to manage reports, merge or split duplicates, and remove resolved issues. Only admin can restore sample data.',
}: {
  title?: string
  subtitle?: string
}) {
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <AuthCard
        defaultRole="staff"
        allowDemoStaff
        title={title}
        subtitle={subtitle}
      />
    </div>
  )
}
