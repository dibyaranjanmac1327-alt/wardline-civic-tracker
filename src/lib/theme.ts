import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'wardline-theme'

/** Runs before hydration (inlined in <head>) so the saved theme never flashes. */
export const themeBootScript = `try{var t=localStorage.getItem('${KEY}');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='dark'}catch(e){}`

function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb)
  obs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  return () => obs.disconnect()
}

const read = (): Theme =>
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => 'light' as Theme)
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* private mode */
    }
  }
  return { theme, toggle }
}

/** Resolve a CSS custom property for canvas drawing (Chart.js cannot read var()). */
export function cssVar(name: string) {
  if (typeof document === 'undefined') return '#888'
  return (
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
    '#888'
  )
}
