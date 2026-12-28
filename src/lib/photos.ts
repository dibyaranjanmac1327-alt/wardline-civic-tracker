import type { IssueCategory } from './types'

function svgUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

/** Crisp offline photo illustrations so demo reports never show broken external images. */
export const SAMPLE_PHOTOS: Record<IssueCategory, { url: string; caption: string }[]> = {
  pothole: [
    {
      url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
        <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe0d8"/><stop offset="1" stop-color="#9cb5aa"/></linearGradient></defs>
        <rect width="400" height="90" fill="url(#sky)"/>
        <rect y="75" width="400" height="185" fill="#464d4c"/>
        <path d="M0 95h400" stroke="#7d8785" stroke-width="4" stroke-dasharray="28 18"/>
        <ellipse cx="205" cy="176" rx="108" ry="44" fill="#232827"/>
        <ellipse cx="208" cy="180" rx="86" ry="30" fill="#171b1a"/>
        <ellipse cx="195" cy="185" rx="52" ry="15" fill="#5e7f8a" fill-opacity="0.72"/>
        <path d="M105 168l-28-14M135 198l-20 26M296 158l34-12M284 202l28 18M190 132l10-18" stroke="#1e2221" stroke-width="3" stroke-linecap="round"/>
        <rect x="295" y="42" width="16" height="44" rx="2" fill="#d97706"/>
        <polygon points="303,20 286,58 320,58" fill="#ea580c" stroke="#fff" stroke-width="2"/>
        <rect x="291" y="43" width="24" height="5" fill="#fff"/>
        <text x="16" y="242" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.85">FIELD CAPTURE · ROAD SURFACE</text>
      </svg>`),
      caption: 'Deep pothole filled with rainwater near curb',
    },
    {
      url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
        <rect width="400" height="260" fill="#545b5a"/>
        <path d="M0 60h400M0 215h400" stroke="#9ea8a6" stroke-width="4"/>
        <polygon points="88,124 148,104 238,112 310,148 265,194 142,190" fill="#252928"/>
        <polygon points="116,134 166,120 232,126 276,150 240,176 154,174" fill="#171918"/>
        <circle cx="176" cy="148" r="10" fill="#6b7280"/><circle cx="212" cy="158" r="7" fill="#4b5563"/><circle cx="145" cy="162" r="6" fill="#6b7280"/>
        <path d="M90 124L45 90M310 148l55 16M238 112l24-30" stroke="#1e2221" stroke-width="3.5"/>
        <text x="16" y="244" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.85">ANGLE 2 · CRUMBLED EDGE</text>
      </svg>`),
      caption: 'Loose gravel around crumbled road crater',
    },
  ],
  streetlight: [
    {
      url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
        <defs><linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f1f24"/><stop offset="1" stop-color="#213c3a"/></linearGradient></defs>
        <rect width="400" height="260" fill="url(#night)"/>
        <rect y="196" width="400" height="64" fill="#182221"/>
        <rect x="18" y="132" width="66" height="64" fill="#132624"/>
        <rect x="308" y="118" width="76" height="78" fill="#132624"/>
        <rect x="34" y="148" width="12" height="14" fill="#fbbf24" fill-opacity="0.7"/>
        <rect x="330" y="138" width="14" height="14" fill="#fbbf24" fill-opacity="0.65"/>
        <rect x="162" y="42" width="12" height="164" rx="2" fill="#4b5563"/>
        <path d="M168 50h72v10h-68z" fill="#6b7280"/>
        <ellipse cx="234" cy="64" rx="18" ry="7" fill="#374151" stroke="#6b7280" stroke-width="2"/>
        <path d="M234 78v28M224 88l-10 12M244 88l10 12" stroke="#f87171" stroke-width="2" stroke-dasharray="4 4"/>
        <text x="16" y="242" fill="#cbd5e1" font-family="monospace" font-size="12" opacity="0.9">DUSK CAPTURE · POLE UNLIT</text>
      </svg>`),
      caption: 'Lamp fixture completely dark after sunset',
    },
    {
      url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
        <rect width="400" height="260" fill="#132024"/>
        <rect y="200" width="400" height="60" fill="#1d2829"/>
        <rect x="120" y="38" width="11" height="168" fill="#64748b"/>
        <path d="M124 46h76v9h-76z" fill="#94a3b8"/>
        <circle cx="192" cy="58" r="38" fill="#fbbf24" fill-opacity="0.16"/>
        <ellipse cx="192" cy="58" rx="16" ry="6" fill="#fde68a"/>
        <circle cx="290" cy="112" r="2.5" fill="#94a3b8"/><circle cx="70" cy="70" r="2" fill="#cbd5e1"/>
        <text x="16" y="242" fill="#cbd5e1" font-family="monospace" font-size="12" opacity="0.9">EVENING CAPTURE · FLICKERING LED</text>
      </svg>`),
      caption: 'Streetlight flickering rapidly every few seconds',
    },
  ],
  garbage: [
    {
      url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
        <rect width="400" height="168" fill="#dde5dc"/>
        <rect y="168" width="400" height="92" fill="#7c7e76"/>
        <rect x="112" y="92" width="84" height="96" rx="8" fill="#0d5c4d"/>
        <rect x="104" y="84" width="100" height="14" rx="4" fill="#094238"/>
        <rect x="214" y="102" width="76" height="86" rx="8" fill="#1f6f5e"/>
        <circle cx="136" cy="78" r="18" fill="#52525b"/><circle cx="164" cy="74" r="20" fill="#d97706" fill-opacity="0.88"/>
        <circle cx="192" cy="82" r="16" fill="#e5e7eb"/><circle cx="102" cy="176" r="22" fill="#3f3f46"/>
        <circle cx="304" cy="182" r="20" fill="#57534e"/><rect x="255" y="170" width="38" height="22" rx="4" fill="#b45309"/>
        <circle cx="238" cy="82" r="14" fill="#f59e0b"/><circle cx="268" cy="94" r="16" fill="#4b5563"/>
        <text x="16" y="242" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.9">CURB CAPTURE · OVERFLOWING BINS</text>
      </svg>`),
      caption: 'Overflowing twin bins spilling onto roadside',
    },
  ],
  water: [
    {
      url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
        <rect width="400" height="130" fill="#d2e6e9"/>
        <rect y="128" width="400" height="132" fill="#5b6668"/>
        <rect x="40" y="138" width="120" height="18" rx="4" fill="#334155"/>
        <ellipse cx="220" cy="196" rx="145" ry="38" fill="#0ea5e9" fill-opacity="0.58"/>
        <ellipse cx="190" cy="184" rx="75" ry="18" fill="#7dd3fc" fill-opacity="0.55"/>
        <path d="M158 148c32-12 52-4 76 16" fill="none" stroke="#e0f2fe" stroke-width="10" stroke-linecap="round"/>
        <path d="M162 146c22-46 68-42 92 6" fill="none" stroke="#bae6fd" stroke-width="6" stroke-dasharray="10 6" stroke-linecap="round"/>
        <circle cx="176" cy="122" r="4" fill="#fff"/><circle cx="212" cy="112" r="5" fill="#fff"/><circle cx="242" cy="130" r="3.5" fill="#fff"/>
        <text x="16" y="244" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.9">STREET CAPTURE · ACTIVE PIPE LEAK</text>
      </svg>`),
      caption: 'Clean water gushing from roadside valve joint',
    },
  ],
  drainage: [
    {
      url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
        <rect width="400" height="120" fill="#cbd5d1"/>
        <rect y="112" width="400" height="148" fill="#4f5653"/>
        <rect x="110" y="136" width="180" height="72" rx="6" fill="#2c3330" stroke="#7f8c86" stroke-width="4"/>
        <path d="M135 136v72M165 136v72M195 136v72M225 136v72M255 136v72" stroke="#636e69" stroke-width="6"/>
        <ellipse cx="205" cy="178" rx="140" ry="44" fill="#5c6b54" fill-opacity="0.78"/>
        <circle cx="152" cy="166" r="14" fill="#78716c"/><circle cx="220" cy="184" r="12" fill="#a8a29e"/><circle cx="255" cy="164" r="10" fill="#57534e"/>
        <text x="16" y="244" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.9">CURB DRAIN · SILT &amp; STANDING WATER</text>
      </svg>`),
      caption: 'Storm grate choked with silt and plastic waste',
    },
  ],
  sidewalk: [
    {
      url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
        <rect width="400" height="90" fill="#dbe3da"/>
        <rect y="90" width="400" height="170" fill="#b8b3a5"/>
        <polygon points="30,115 170,115 155,190 15,190" fill="#a19c8e" stroke="#6f6a5e" stroke-width="3"/>
        <polygon points="182,126 320,108 310,192 172,196" fill="#928d7f" stroke="#57534e" stroke-width="3"/>
        <polygon points="200,152 292,146 286,192 188,195" fill="#6b6659"/>
        <path d="M182 126l56 38-36 32" stroke="#292524" stroke-width="3.5" fill="none"/>
        <text x="16" y="244" fill="#292524" font-family="monospace" font-size="12" opacity="0.85">FOOTPATH CAPTURE · TILTED SLABS</text>
      </svg>`),
      caption: 'Raised and cracked concrete footpath slabs',
    },
  ],
  other: [
    {
      url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
        <rect width="400" height="260" fill="#d8e0d9"/>
        <rect y="182" width="400" height="78" fill="#5e6862"/>
        <rect x="192" y="88" width="16" height="98" fill="#475569"/>
        <polygon points="200,48 158,108 242,108" fill="#fbbf24" stroke="#78350f" stroke-width="4" transform="rotate(-14 200 84)"/>
        <text x="16" y="242" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.9">STREET CAPTURE · GENERAL ISSUE</text>
      </svg>`),
      caption: 'Damaged roadside signage leaning toward lane',
    },
  ],
}

export function defaultPhotoFor(category: IssueCategory, variant = 0): string {
  const list = SAMPLE_PHOTOS[category] ?? SAMPLE_PHOTOS.other
  return list[variant % list.length].url
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read image file'))
    reader.readAsDataURL(file)
  })
}
