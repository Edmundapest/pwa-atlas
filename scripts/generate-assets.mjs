import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve('assets');
const icons = path.join(OUT, 'icons');
const splash = path.join(OUT, 'splash');
const media = path.join(OUT, 'media');
await Promise.all([icons, splash, media, path.join(OUT, 'screenshots')].map((d) => mkdir(d, { recursive: true })));

const BRAND = {
  bg: '#07080A',
  bg2: '#0B0D10',
  lime: '#D8FF4F',
  lime2: '#9BFF3D',
  cyan: '#67F5DE',
  text: '#F4F5F2',
  muted: '#8B919B',
};

/** The atlas mark: an orbital hexagon around a luminous core. */
function mark({ size = 512, inset = 0, rounded = false, glow = true } = {}) {
  const s = 512;
  const k = 1 - inset * 2;
  const cx = s / 2;
  const cy = s / 2;
  const h = 150 * k;
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = ((-90 + i * 60) * Math.PI) / 180;
    pts.push(`${(cx + Math.cos(a) * h * 1.12).toFixed(2)},${(cy + Math.sin(a) * h * 1.12).toFixed(2)}`);
  }
  const satX = (256 + 150 * 1.12 * k * Math.cos(-Math.PI / 3)).toFixed(2);
  const satY = (256 + 150 * 1.12 * k * Math.sin(-Math.PI / 3)).toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${BRAND.lime}"/>
      <stop offset=".52" stop-color="${BRAND.lime2}"/>
      <stop offset="1" stop-color="${BRAND.cyan}"/>
    </linearGradient>
    <radialGradient id="bg" cx=".28" cy=".18" r=".95">
      <stop offset="0" stop-color="#14180C"/>
      <stop offset=".55" stop-color="${BRAND.bg2}"/>
      <stop offset="1" stop-color="${BRAND.bg}"/>
    </radialGradient>
    <radialGradient id="core" cx=".38" cy=".32" r=".75">
      <stop offset="0" stop-color="#F4FFD0"/>
      <stop offset=".35" stop-color="${BRAND.lime}"/>
      <stop offset="1" stop-color="#7BC412"/>
    </radialGradient>
    <radialGradient id="halo" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${BRAND.lime}" stop-opacity=".45"/>
      <stop offset="1" stop-color="${BRAND.lime}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#bg)"/>
  ${glow ? `<circle cx="256" cy="256" r="205" fill="url(#halo)"/>` : ''}
  <polygon points="${pts.join(' ')}" fill="none" stroke="url(#g)" stroke-width="${Math.max(10, 24 * k)}" stroke-linejoin="round"/>
  <polygon points="${pts.join(' ')}" fill="none" stroke="#FFFFFF" stroke-opacity=".07" stroke-width="${Math.max(2, 3 * k)}" stroke-linejoin="round" transform="translate(0 0) scale(.86)" transform-origin="256 256"/>
  <circle cx="256" cy="256" r="${70 * k}" fill="url(#core)"/>
  <circle cx="238" cy="232" r="${18 * k}" fill="#FFFFFF" fill-opacity=".75"/>
  <circle cx="${satX}" cy="${satY}" r="${21 * k}" fill="${BRAND.cyan}" stroke="${BRAND.bg}" stroke-width="${8 * k}"/>
</svg>`;
}

async function png(svg, file, width, height) {
  let img = sharp(Buffer.from(svg));
  if (width) img = img.resize(width, height ?? width);
  await img.png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(file);
}

/** Inline the mark without leaking its gradient IDs into the outer SVG. */
function embedMark(size) {
  return mark({ size })
    .replace(/<svg[^>]*>|<\/svg>/g, '')
    .replace(/id="([^"]+)"/g, 'id="logo-$1"')
    .replace(/url\(#([^)]+)\)/g, 'url(#logo-$1)');
}

// ---- Icons -------------------------------------------------------------
const iconSvg = mark();
await writeFile(path.join(icons, 'icon.svg'), iconSvg);
const sizes = [32, 180, 192, 512, 1024];
for (const size of sizes) {
  const name = size === 180 ? 'apple-touch-icon-180.png' : `icon-${size}.png`;
  await png(iconSvg, path.join(icons, name), size);
}
await png(mark({ inset: 0.14 }), path.join(icons, 'maskable-512.png'), 512);
await png(mark({ inset: 0.1 }), path.join(icons, 'maskable-1024.png'), 1024);
await png(mark({ rounded: true }), path.join(icons, 'favicon.png'), 64);

// ---- Splash screens ----------------------------------------------------
const splashSizes = [
  [1320, 2868, 440, 956, 3],
  [1206, 2622, 402, 874, 3],
  [1290, 2796, 430, 932, 3],
  [1179, 2556, 393, 852, 3],
  [1284, 2778, 428, 926, 3],
  [1260, 2736, 420, 912, 3],
  [1170, 2532, 390, 844, 3],
  [1242, 2688, 414, 896, 3],
  [1125, 2436, 375, 812, 3],
  [828, 1792, 414, 896, 2],
  [750, 1334, 375, 667, 2],
  [1242, 2208, 414, 736, 3],
  [2048, 2732, 1024, 1366, 2],
  [1668, 2388, 834, 1194, 2],
  [1640, 2360, 820, 1180, 2],
  [1536, 2048, 768, 1024, 2],
  [1488, 2266, 744, 1133, 2],
  [1620, 2160, 810, 1080, 2],
];

const splashMeta = [];
for (const [w, h, dw, dh, dpr] of splashSizes) {
  const logo = Math.round(w * 0.255);
  const title = Math.round(w * 0.085);
  const tag = Math.round(w * 0.021);
  const gap = Math.round(h * 0.055);
  const inner = embedMark(logo);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="bg" cx=".26" cy=".18" r="1.05">
      <stop offset="0" stop-color="#161C0C"/>
      <stop offset=".45" stop-color="#0A0C0F"/>
      <stop offset="1" stop-color="${BRAND.bg}"/>
    </radialGradient>
    <radialGradient id="ga" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${BRAND.lime}" stop-opacity=".2"/>
      <stop offset="1" stop-color="${BRAND.lime}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="gb" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${BRAND.cyan}" stop-opacity=".14"/>
      <stop offset="1" stop-color="${BRAND.cyan}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="${Math.round(w * 0.08)}" height="${Math.round(w * 0.08)}" patternUnits="userSpaceOnUse">
      <path d="M ${Math.round(w * 0.08)} 0 L 0 0 0 ${Math.round(w * 0.08)}" fill="none" stroke="#FFFFFF" stroke-opacity=".035" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <rect width="${w}" height="${h}" fill="url(#grid)"/>
  <circle cx="${w * 0.18}" cy="${h * 0.14}" r="${w * 0.65}" fill="url(#ga)"/>
  <circle cx="${w * 0.9}" cy="${h * 0.86}" r="${w * 0.55}" fill="url(#gb)"/>
  <rect x="${w * 0.08}" y="${h * 0.08}" width="${w * 0.84}" height="${h * 0.84}" rx="${w * 0.06}" fill="none" stroke="#FFFFFF" stroke-opacity=".05"/>
  <g transform="translate(${(w - logo) / 2} ${h * 0.34 - logo / 2})">${inner}</g>
  <text x="50%" y="${h * 0.34 + logo / 2 + gap}" text-anchor="middle" fill="${BRAND.text}" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="${title}" font-weight="700" letter-spacing="${Math.round(title * 0.16)}">PWA ATLAS</text>
  <text x="50%" y="${h * 0.34 + logo / 2 + gap + title * 1.45}" text-anchor="middle" fill="${BRAND.muted}" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="${tag}" font-weight="500" letter-spacing="${Math.round(tag * 0.28)}">EVERY CAPABILITY · ONE HOME SCREEN</text>
  <text x="50%" y="${h * 0.91}" text-anchor="middle" fill="${BRAND.muted}" fill-opacity=".55" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="${Math.round(tag * 0.8)}" letter-spacing="${Math.round(tag * 0.24)}">OFFLINE FIRST · OPEN SOURCE</text>
</svg>`;
  const name = `splash-${w}x${h}.png`;
  await png(svg, path.join(splash, name), w, h);
  splashMeta.push({ w, h, dw, dh, dpr, file: `assets/splash/${name}` });
}
await writeFile(path.join(splash, 'index.json'), JSON.stringify(splashMeta, null, 2));

// ---- Social / OG image -------------------------------------------------
const ogW = 1200;
const ogH = 630;
const ogLogo = 190;
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="${ogW}" height="${ogH}" viewBox="0 0 ${ogW} ${ogH}">
  <defs>
    <radialGradient id="bg" cx=".24" cy=".15" r="1.1">
      <stop offset="0" stop-color="#171D0D"/><stop offset=".5" stop-color="#0A0C0F"/><stop offset="1" stop-color="#07080A"/>
    </radialGradient>
    <radialGradient id="ga" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${BRAND.lime}" stop-opacity=".22"/><stop offset="1" stop-color="${BRAND.lime}" stop-opacity="0"/></radialGradient>
    <radialGradient id="gb" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${BRAND.cyan}" stop-opacity=".18"/><stop offset="1" stop-color="${BRAND.cyan}" stop-opacity="0"/></radialGradient>
    <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M 60 0 L 0 0 0 60" fill="none" stroke="#fff" stroke-opacity=".04"/></pattern>
  </defs>
  <rect width="${ogW}" height="${ogH}" fill="url(#bg)"/><rect width="${ogW}" height="${ogH}" fill="url(#grid)"/>
  <circle cx="140" cy="90" r="420" fill="url(#ga)"/><circle cx="1130" cy="600" r="360" fill="url(#gb)"/>
  <g transform="translate(74 80)">${embedMark(ogLogo)}</g>
  <text x="74" y="372" fill="${BRAND.muted}" font-family="Segoe UI, Arial, sans-serif" font-size="21" font-weight="600" letter-spacing="6">IOS CAPABILITY FIELD GUIDE</text>
  <text x="72" y="468" fill="${BRAND.text}" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="76" font-weight="700" letter-spacing="-3">PWA ATLAS</text>
  <text x="74" y="520" fill="${BRAND.muted}" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="400">Every PWA capability. One home screen.</text>
  <g font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="600" letter-spacing="1">
    <rect x="74" y="560" rx="18" width="112" height="36" fill="${BRAND.lime}" fill-opacity=".1" stroke="${BRAND.lime}" stroke-opacity=".4"/>
    <text x="130" y="584" text-anchor="middle" fill="${BRAND.lime}">OFFLINE</text>
    <rect x="198" y="560" rx="18" width="96" height="36" fill="#fff" fill-opacity=".04" stroke="#fff" stroke-opacity=".14"/>
    <text x="246" y="584" text-anchor="middle" fill="${BRAND.text}">PUSH</text>
    <rect x="306" y="560" rx="18" width="116" height="36" fill="#fff" fill-opacity=".04" stroke="#fff" stroke-opacity=".14"/>
    <text x="364" y="584" text-anchor="middle" fill="${BRAND.text}">CAMERA</text>
    <rect x="434" y="560" rx="18" width="86" height="36" fill="#fff" fill-opacity=".04" stroke="#fff" stroke-opacity=".14"/>
    <text x="477" y="584" text-anchor="middle" fill="${BRAND.text}">AR</text>
    <rect x="532" y="560" rx="18" width="128" height="36" fill="#fff" fill-opacity=".04" stroke="#fff" stroke-opacity=".14"/>
    <text x="596" y="584" text-anchor="middle" fill="${BRAND.text}">WEBGPU</text>
  </g>
  <text x="1126" y="584" text-anchor="end" fill="${BRAND.muted}" font-family="Segoe UI, Arial, sans-serif" font-size="17">edmundapest.github.io/pwa-atlas</text>
</svg>`;
await png(og, path.join(OUT, 'og.png'), ogW, ogH);

// ---- Media poster (for the video + PiP card) ---------------------------
const pw = 1080;
const ph = 1920;
const poster = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="0 0 ${pw} ${ph}">
  <defs>
    <radialGradient id="bg" cx=".5" cy=".36" r=".85"><stop offset="0" stop-color="#18200D"/><stop offset=".55" stop-color="#0A0C10"/><stop offset="1" stop-color="#060708"/></radialGradient>
    <radialGradient id="orb" cx=".36" cy=".3" r=".7"><stop offset="0" stop-color="#F4FFCB"/><stop offset=".38" stop-color="${BRAND.lime}"/><stop offset="1" stop-color="#6F9E0A"/></radialGradient>
    <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${BRAND.lime}" stop-opacity=".42"/><stop offset=".6" stop-color="${BRAND.lime}" stop-opacity=".10"/><stop offset="1" stop-color="${BRAND.lime}" stop-opacity="0"/></radialGradient>
    <pattern id="grid" width="90" height="90" patternUnits="userSpaceOnUse"><path d="M 90 0 L 0 0 0 90" fill="none" stroke="#fff" stroke-opacity=".05"/></pattern>
  </defs>
  <rect width="${pw}" height="${ph}" fill="url(#bg)"/><rect width="${pw}" height="${ph}" fill="url(#grid)"/>
  <circle cx="${pw / 2}" cy="${ph * 0.42}" r="470" fill="url(#glow)"/>
  <circle cx="${pw / 2}" cy="${ph * 0.42}" r="220" fill="url(#orb)"/>
  <ellipse cx="${pw / 2}" cy="${ph * 0.42 + 250}" rx="330" ry="58" fill="${BRAND.lime}" opacity=".08"/>
  <g fill="none" stroke="${BRAND.lime}" stroke-opacity=".5">
    <ellipse cx="${pw / 2}" cy="${ph * 0.42}" rx="390" ry="150" transform="rotate(-18 ${pw / 2} ${ph * 0.42})"/>
    <ellipse cx="${pw / 2}" cy="${ph * 0.42}" rx="430" ry="185" transform="rotate(24 ${pw / 2} ${ph * 0.42})" stroke-opacity=".2"/>
  </g>
  <circle cx="${pw * 0.78}" cy="${ph * 0.31}" r="17" fill="${BRAND.cyan}"/>
  <text x="50%" y="${ph * 0.72}" text-anchor="middle" fill="${BRAND.text}" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="104" font-weight="700" letter-spacing="8">PWA ATLAS</text>
  <text x="50%" y="${ph * 0.765}" text-anchor="middle" fill="${BRAND.muted}" font-family="Segoe UI, Arial, sans-serif" font-size="34" letter-spacing="12">MEDIA SESSION · NOW PLAYING</text>
  <text x="50%" y="${ph * 0.88}" text-anchor="middle" fill="${BRAND.lime}" font-family="Segoe UI, Arial, sans-serif" font-size="30" letter-spacing="8">EVERY CAPABILITY · ONE HOME SCREEN</text>
</svg>`;
await png(poster, path.join(media, 'pip-poster.png'), pw, ph);

// ---- AR poster ---------------------------------------------------------
const ar = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
  <defs>
    <radialGradient id="bg" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="#1A2110"/><stop offset=".6" stop-color="#0A0C0F"/><stop offset="1" stop-color="#060708"/></radialGradient>
    <radialGradient id="orb" cx=".35" cy=".28" r=".72"><stop offset="0" stop-color="#F6FFD5"/><stop offset=".4" stop-color="${BRAND.lime}"/><stop offset="1" stop-color="#6E9C0B"/></radialGradient>
    <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${BRAND.lime}" stop-opacity=".35"/><stop offset="1" stop-color="${BRAND.lime}" stop-opacity="0"/></radialGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BRAND.lime}" stop-opacity=".18"/><stop offset="1" stop-color="${BRAND.lime}" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="1200" height="1200" fill="url(#bg)"/>
  <circle cx="600" cy="500" r="390" fill="url(#glow)"/>
  <ellipse cx="600" cy="840" rx="300" ry="70" fill="url(#floor)"/>
  <circle cx="600" cy="500" r="190" fill="url(#orb)"/>
  <ellipse cx="600" cy="500" rx="330" ry="120" fill="none" stroke="${BRAND.lime}" stroke-opacity=".55" stroke-width="3" transform="rotate(-16 600 500)"/>
  <circle cx="880" cy="400" r="18" fill="${BRAND.cyan}"/>
  <text x="600" y="1000" text-anchor="middle" fill="${BRAND.text}" font-family="Segoe UI, Arial, sans-serif" font-size="66" font-weight="700" letter-spacing="10">PWA ATLAS</text>
  <text x="600" y="1050" text-anchor="middle" fill="${BRAND.muted}" font-family="Segoe UI, Arial, sans-serif" font-size="26" letter-spacing="8">POINT · TAP · PLACE</text>
</svg>`;
await png(ar, path.join(media, 'ar-poster.png'), 1200, 1200);

console.log('generated icons, splash screens, og, posters');
