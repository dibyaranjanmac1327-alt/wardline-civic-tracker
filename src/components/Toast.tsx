import { useEffect, useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'

export function useToast() {
  const [toast, setToast] = useState<{ id: number; msg: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const show = (msg: string) => {
    clearTimeout(timer.current)
    setToast({ id: Date.now(), msg })
    timer.current = setTimeout(() => setToast(null), 4200)
  }
  return { toast, show }
}

export function Toast({
  toast,
}: {
  toast: { id: number; msg: string } | null
}) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
    >
      {toast && (
        <p
          key={toast.id}
          className="rise flex max-w-lg items-start gap-2 rounded-xl bg-ink px-4 py-3 text-sm text-paper shadow-2xl"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          {toast.msg}
        </p>
      )}
    </div>
  )
}
