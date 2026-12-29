import { LogOut, Save, User, X } from 'lucide-react'
import { useState } from 'react'
import { useCivicStore } from '../lib/store'
import { AuthCard } from './StaffLogin'

export function AccountModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { auth, updateProfile, logout } = useCivicStore()
  const [name, setName] = useState(auth.user?.name || auth.user?.username || '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  )
  const [saving, setSaving] = useState(false)

  if (!open) return null

  const canEditProfile =
    auth.authenticated &&
    auth.user?.role !== 'demo' &&
    auth.user?.id !== 'ADMIN'

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setMsg(null)
    const res = await updateProfile({
      name: name.trim(),
      ...(newPassword ? { currentPassword, newPassword } : {}),
    })
    setSaving(false)
    if (!res.ok) {
      setMsg({ kind: 'err', text: res.error || 'Could not save changes.' })
      return
    }
    setCurrentPassword('')
    setNewPassword('')
    setMsg({ kind: 'ok', text: 'Account updated and saved.' })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Account settings"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account dialog"
          className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full border border-line bg-paper text-ink-2 hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        {!auth.authenticated ? (
          <AuthCard
            defaultRole="resident"
            allowDemoStaff={false}
            subtitle="Save your name, set your own password, and track your submitted reports across devices."
            onSuccess={onClose}
          />
        ) : (
          <div className="space-y-4 rounded-2xl border border-line bg-card p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand">
                <User className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-brand">
                  {auth.user?.role} account
                </p>
                <h2 className="truncate font-display text-2xl">
                  {auth.user?.name || auth.user?.username}
                </h2>
                <p className="truncate font-mono text-[11px] text-ink-3">
                  {auth.user?.email || auth.user?.username}
                </p>
              </div>
            </div>

            {canEditProfile ? (
              <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
                <label className="block text-xs font-semibold text-ink-2">
                  Display name
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </label>

                <div className="space-y-2 border-t border-line pt-3">
                  <p className="text-[11px] font-semibold text-ink-2">
                    Change password (optional)
                  </p>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 6 characters)"
                    autoComplete="new-password"
                    minLength={newPassword ? 6 : undefined}
                    className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>

                {msg && (
                  <p
                    className={`rounded-xl px-3 py-2 text-xs ${
                      msg.kind === 'ok'
                        ? 'bg-brand-tint text-brand'
                        : 'bg-red-500/10 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {msg.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:text-[#0e1312]"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </form>
            ) : (
              <p className="rounded-xl border border-dashed border-line bg-paper p-3 text-xs text-ink-2">
                {auth.user?.role === 'demo'
                  ? 'You are using the temporary demo staff preview. Create a personal account to save your own name and password.'
                  : 'Admin credentials are managed via STAFF_USERNAME and STAFF_PASSWORD environment variables.'}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                void logout().then(onClose)
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-line bg-paper px-4 py-2 text-xs font-semibold text-ink-2 hover:border-red-500 hover:text-red-600"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
