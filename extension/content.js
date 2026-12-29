/* Floating Wardline verified-hazard overlay for Google Maps. */
(() => {
  const DEFAULT_SERVER = 'https://civic-tracker.fly.dev'
  if (document.getElementById('wardline-maps-widget')) return

  const widget = document.createElement('div')
  widget.id = 'wardline-maps-widget'
  widget.innerHTML = `
    <div class="wl-hdr" role="button" tabindex="0" aria-label="Toggle Wardline Road Safety overlay">
      <span>Wardline Road Safety</span>
      <span class="wl-badge wl-clear" id="wl-badge">…</span>
    </div>
    <div class="wl-body" id="wl-body">Checking verified hazards…</div>
  `
  document.body.appendChild(widget)

  const hdr = widget.querySelector('.wl-hdr')
  hdr.addEventListener('click', () => widget.classList.toggle('wl-collapsed'))

  function readMapCenter() {
    const m = location.href.match(/@(-?\d+\.\d+),(-?\d+\.\d+),/)
    if (!m) return null
    return { lat: Number(m[1]), lng: Number(m[2]) }
  }

  function escapeText(s) {
    const d = document.createElement('div')
    d.textContent = String(s || '')
    return d.innerHTML
  }

  async function refresh() {
    let server = DEFAULT_SERVER
    let rainy = false
    let night = false
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        const stored = await chrome.storage.local.get([
          'wardlineServer',
          'wardlineRainy',
          'wardlineNight',
        ])
        if (stored.wardlineServer) server = stored.wardlineServer
        rainy = Boolean(stored.wardlineRainy)
        night = Boolean(stored.wardlineNight)
      }
    } catch {
      /* ignore */
    }

    const center = readMapCenter()
    const query = center
      ? `?lat=${encodeURIComponent(center.lat)}&lng=${encodeURIComponent(center.lng)}&radiusKm=15`
      : ''

    const badge = document.getElementById('wl-badge')
    const body = document.getElementById('wl-body')
    if (!badge || !body) return

    try {
      const res = await fetch(`${server}/api/public/hazards${query}`)
      if (!res.ok) throw new Error('fetch failed')
      const data = await res.json()
      const list = data.hazards || []

      badge.textContent = list.length === 0 ? 'Clear' : `${list.length} alert${list.length === 1 ? '' : 's'}`
      badge.className = list.length === 0 ? 'wl-badge wl-clear' : 'wl-badge'

      if (list.length === 0) {
        body.innerHTML = `
          <div>No corporation-verified hazards in this area right now.</div>
          <div class="wl-ftr">
            <span>Auto-syncs every 30s</span>
            <a href="${server}/safety" target="_blank" rel="noreferrer">Open map</a>
          </div>
        `
        return
      }

      const itemsHtml = list
        .slice(0, 5)
        .map((h) => {
          const tag =
            rainy && h.rainRisk
              ? 'Avoid in rain'
              : night && h.nightRisk
                ? 'No lights · Caution'
                : h.baseSeverity === 'avoid'
                  ? 'Avoid road'
                  : 'Caution'
          return `
            <div class="wl-item">
              <strong>${escapeText(tag)}: ${escapeText(h.title)}</strong>
              <span>${escapeText(h.drivingAdvice)}</span>
              <a href="${h.googleMapsUrl}" target="_blank" rel="noreferrer">Focus pin →</a>
            </div>
          `
        })
        .join('')

      body.innerHTML = `
        ${itemsHtml}
        <div class="wl-ftr">
          <span>${data.resolvedCount || 0} cleared after repair</span>
          <a href="${server}/safety" target="_blank" rel="noreferrer">Full safety map</a>
        </div>
      `
    } catch {
      badge.textContent = 'Offline'
      badge.className = 'wl-badge wl-clear'
      body.textContent = 'Unable to reach Wardline hazards feed.'
    }
  }

  void refresh()
  let lastUrl = location.href
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href
      void refresh()
    }
  }, 4000)
  setInterval(() => void refresh(), 30_000)
})()
