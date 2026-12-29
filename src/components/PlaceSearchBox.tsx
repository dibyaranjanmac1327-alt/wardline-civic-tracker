import { Loader2, MapPin, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { searchPlaces, type PlaceSuggestion } from '../lib/geolocation'
import type { GeoPoint } from '../lib/types'

interface PlaceSearchBoxProps {
  bias?: GeoPoint
  placeholder?: string
  ariaLabel?: string
  selectedLabel?: string
  onSelectPlace: (place: PlaceSuggestion) => void
  onClear?: () => void
}

export function PlaceSearchBox({
  bias,
  placeholder = 'Search any street, landmark, area, or city…',
  ariaLabel = 'Search location or place name',
  selectedLabel,
  onSelectPlace,
  onClear,
}: PlaceSearchBoxProps) {
  const [query, setQuery] = useState(selectedLabel ?? '')
  const [results, setResults] = useState<PlaceSuggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const skipNextSearchRef = useRef(false)

  useEffect(() => {
    if (selectedLabel == null) return
    skipNextSearchRef.current = true
    setQuery(selectedLabel)
    setOpen(false)
  }, [selectedLabel])

  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false
      return
    }
    const q = query.trim()
    if (q.length < 3) {
      setResults([])
      setLoading(false)
      return
    }
    const timer = setTimeout(() => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setLoading(true)
      void searchPlaces(q, bias, controller.signal).then((items) => {
        if (controller.signal.aborted) return
        setResults(items)
        setOpen(true)
        setLoading(false)
      })
    }, 320)

    return () => {
      clearTimeout(timer)
      abortRef.current?.abort()
    }
  }, [query, bias])

  return (
    <div className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-3" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => {
            if (results.length > 0) setOpen(true)
          }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className="w-full rounded-xl border border-line bg-card py-2 pl-9 pr-9 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none"
        />
        {loading ? (
          <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-brand" />
        ) : (
          query && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setResults([])
                setOpen(false)
                onClear?.()
              }}
              aria-label="Clear location search"
              className="absolute right-2.5 top-2 rounded-full p-0.5 text-ink-3 hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {open && results.length > 0 && (
        <ul className="absolute inset-x-0 z-30 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-line bg-card p-1 shadow-xl">
          {results.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  onSelectPlace(item)
                  setQuery(item.label)
                  setOpen(false)
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition-colors hover:bg-brand-tint/60"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">
                    {item.label}
                  </span>
                  {item.sublabel && (
                    <span className="block truncate text-[11px] text-ink-2">
                      {item.sublabel}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
