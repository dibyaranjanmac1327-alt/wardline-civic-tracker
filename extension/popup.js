const DEFAULT_SERVER = 'https://civic-tracker.fly.dev'

const rainyEl = document.getElementById('rainy')
const nightEl = document.getElementById('night')
const serverEl = document.getElementById('server-select')
const refreshBtn = document.getElementById('refresh-btn')
const metaEl = document.getElementById('meta')
const listEl = document.getElementById('list')
const openSiteEl = document.getElementById('open-site')
const pillEl = document.getElementById('status-pill')

function severityFor(h, rainy, night) {
  if (rainy && h.rainRisk) return { kind: 'avoid', label: 'Avoid in rain' }
  if (night && h.nightRisk) return { kind: 'caution', label: 'No lights · Caution' }
  if (h.baseSeverity === 'avoid') return { kind: 'avoid', label: 'Avoid road' }
  return { kind: 'caution', label: 'Caution' }
}

async function loadHazards() {
  const server = serverEl.value || DEFAULT_SERVER
  const rainy = rainyEl.checked
  const night = nightEl.checked
  openSiteEl.href = `${server}/safety`
  metaEl.textContent = 'Checking verified road hazards…'

  try {
    const res = await fetch(`${server}/api/public/hazards`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    const hazards = data.hazards || []
    pillEl.textContent = `${hazards.length} active`
    metaEl.textContent = `${hazards.length} verified hazard${hazards.length === 1 ? '' : 's'} · ${data.resolvedCount || 0} cleared`

    listEl.innerHTML = ''
    if (hazards.length === 0) {
      const li = document.createElement('li')
      li.className = 'empty'
      li.textContent = 'All monitored roads are clear!'
      listEl.appendChild(li)
      return
    }

    for (const h of hazards) {
      const sev = severityFor(h, rainy, night)
      const li = document.createElement('li')
      li.className = 'card'
      li.innerHTML = `
        <div class="card-top">
          <span class="sev sev-${sev.kind}">${sev.label}</span>
          <span style="font-size:10px;color:#768480">${h.id}</span>
        </div>
        <p class="title"></p>
        <p class="addr"></p>
        <p class="advice"></p>
        <a class="link" target="_blank" rel="noreferrer">Open in Google Maps →</a>
      `
      li.querySelector('.title').textContent = h.title
      li.querySelector('.addr').textContent = h.address
      li.querySelector('.advice').textContent = h.drivingAdvice
      li.querySelector('.link').href = h.googleMapsUrl
      listEl.appendChild(li)
    }
  } catch (err) {
    pillEl.textContent = 'Offline'
    metaEl.textContent = `Could not reach ${server}. Make sure the server is running.`
    listEl.innerHTML = ''
  }
}

function savePrefs() {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.set({
      wardlineServer: serverEl.value,
      wardlineRainy: rainyEl.checked,
      wardlineNight: nightEl.checked,
    })
  }
}

if (typeof chrome !== 'undefined' && chrome.storage?.local) {
  chrome.storage.local.get(
    ['wardlineServer', 'wardlineRainy', 'wardlineNight'],
    (res) => {
      if (res.wardlineServer) serverEl.value = res.wardlineServer
      rainyEl.checked = Boolean(res.wardlineRainy)
      nightEl.checked = Boolean(res.wardlineNight)
      void loadHazards()
    },
  )
} else {
  void loadHazards()
}

rainyEl.addEventListener('change', () => {
  savePrefs()
  void loadHazards()
})
nightEl.addEventListener('change', () => {
  savePrefs()
  void loadHazards()
})
serverEl.addEventListener('change', () => {
  savePrefs()
  void loadHazards()
})
refreshBtn.addEventListener('click', () => void loadHazards())
