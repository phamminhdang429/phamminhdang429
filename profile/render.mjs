#!/usr/bin/env node
// Renders the GitHub profile README as self-contained animated SVG cards.
// Every card is generated twice (light + dark) and written to profile/cards/.
import fs from 'node:fs/promises'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import * as simpleIcons from 'simple-icons'
import subsetFont from 'subset-font'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const config = JSON.parse(await fs.readFile(path.join(here, 'config.json'), 'utf8'))
const cardsDir = path.join(here, 'cards')
const dataFile = path.join(here, 'data', 'github.json')
const fonts = {
  400: await fs.readFile(path.join(here, 'fonts', 'JetBrainsMono-Regular.ttf')),
  700: await fs.readFile(path.join(here, 'fonts', 'JetBrainsMono-Bold.ttf')),
}

// Palette from the reference design (light / dark).
const THEMES = {
  light: {
    name: 'light',
    card: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    muted: '#7A5E5A',
    accent: '#E1141A',
    empty: '#F1E2DD',
    tile: '#F5E8E1',
    chip: '#F3E2DA',
    shade: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    stats: ['#F7C6BF', '#F2A69C', '#EC7069', '#E1141A', '#C4141A'],
    footerRamp: ['#F7C6BF', '#F08A80', '#E1141A', '#B81016'],
    lang: ['#C4141A', '#E1141A', '#F08A80', '#F4BDB6', '#DDB7B0', '#C9BBB8'],
    photo: ['#8A0A0F', '#A80C12', '#C8141A', '#E1141A', '#EE6A62', '#F4A69E', '#F9D2CB'],
  },
  dark: {
    name: 'dark',
    card: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    muted: '#A98F8B',
    accent: '#FF5A5E',
    empty: '#24100F',
    tile: '#1D1011',
    chip: '#2A1718',
    shade: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    stats: ['#5A0D12', '#8F1116', '#C4141A', '#E1141A', '#FF5A5E'],
    footerRamp: ['#5A0D12', '#9A1218', '#C4141A', '#E1141A', '#FF5A5E'],
    lang: ['#FF5A5E', '#E1141A', '#F08A80', '#F7C6BF', '#D8A6A0', '#8A7B76'],
    photo: ['#3A1416', '#5A0D12', '#7A1016', '#9A1218', '#C4141A', '#E1141A', '#FF5A5E'],
  },
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LANG_DOT = {
  JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572A5', Java: '#b07219',
  HTML: '#e34c26', CSS: '#563d7c', Shell: '#89e051', 'Jupyter Notebook': '#DA5B0B',
}

// 5x7 pixel font for the header name.
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
}

// Line icons for logos that simple-icons doesn't provide.
const CUSTOM_ICONS = {
  java: {
    stroke: true,
    body: '<path d="M6 9h11v4.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 6 13.5V9z"/><path d="M17 10h1.5a2 2 0 0 1 0 4H17"/><path d="M8.5 6.5c0-1.2 1-1.4 1-2.5M12 6.5c0-1.2 1-1.4 1-2.5"/><path d="M9 21h6"/>',
  },
  windows: {
    stroke: true,
    body: '<path d="M4 5.5 11 4.5v6.5H4zM13 4.2l7-1v7H13zM4 13h7v6.5L4 18.5zM13 13h7v7.8l-7-1z"/>',
  },
  ocr: {
    stroke: true,
    body: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M7 9h10M7 12h8M7 15h6"/>',
  },
  email: {
    stroke: true,
    body: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7.5 12 13.5l8.5-6"/>',
  },
  star: {
    stroke: true,
    body: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/>',
  },
  people: {
    stroke: true,
    body: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20v-1.3A4.2 4.2 0 0 1 7.7 14.5h2.6a4.2 4.2 0 0 1 4.2 4.2V20"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.8M17.4 14.7a4.2 4.2 0 0 1 3.1 4V20"/>',
  },
}

const R = (v) => Math.round(v * 100) / 100
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fmt = (n) => Number(n).toLocaleString('en-US')
const sum = (arr) => arr.reduce((a, b) => a + b, 0)

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shortHash(text) {
  let h = 2166136261 >>> 0
  for (const ch of text) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7)
}

function wrapWords(text, maxChars) {
  const lines = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    if (!line.length) line = word
    else if ((line + ' ' + word).length <= maxChars) line += ' ' + word
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

function iconSvg(key, x, y, size, color) {
  const [kind, name] = key.split(':')
  if (kind === 'simple') {
    const icon = simpleIcons[name]
    if (!icon) throw new Error(`Unknown simple-icons key: ${name}`)
    return `<g transform="translate(${R(x)} ${R(y)}) scale(${R(size / 24)})"><path d="${icon.path}" fill="${color}"/></g>`
  }
  const icon = CUSTOM_ICONS[name]
  if (!icon) throw new Error(`Unknown custom icon: ${name}`)
  return `<g transform="translate(${R(x)} ${R(y)}) scale(${R(size / 24)})" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon.body}</g>`
}

// Text runs into the card's @font-face subset. Every character drawn is recorded.
class Canvas {
  constructor(theme, w, h) {
    this.t = theme
    this.w = w
    this.h = h
    this.parts = []
    this.chars = new Set()
    this.weights = new Set()
  }
  esc(s) {
    for (const ch of String(s)) this.chars.add(ch)
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }
  add(s) {
    this.parts.push(s)
  }
  text(x, y, content, opts = {}) {
    const { size = 16, weight = 400, fill, anchor = 'start', opacity, extra = '' } = opts
    const color = fill ?? this.t.text
    this.weights.add(weight)
    let inner
    if (Array.isArray(content)) {
      inner = content
        .map((part) => {
          if (typeof part === 'string') return this.esc(part)
          const pw = part.weight ?? weight
          this.weights.add(pw)
          const attrs = []
          if (part.fill) attrs.push(`fill="${part.fill}"`)
          if (part.weight && part.weight !== weight) attrs.push(`font-weight="${part.weight}"`)
          if (part.opacity != null) attrs.push(`opacity="${part.opacity}"`)
          return `<tspan${attrs.length ? ' ' + attrs.join(' ') : ''}>${this.esc(part.t)}</tspan>`
        })
        .join('')
    } else {
      inner = this.esc(content)
    }
    return `<text x="${R(x)}" y="${R(y)}" font-size="${R(size)}" font-weight="${weight}" fill="${color}"${
      anchor !== 'start' ? ` text-anchor="${anchor}"` : ''
    }${opacity != null ? ` opacity="${opacity}"` : ''}${extra ? ' ' + extra : ''}>${inner}</text>`
  }
  async svg({ css = '', defs = '' } = {}) {
    const used = [...this.chars].sort().join('')
    const faces = []
    for (const weight of [400, 700]) {
      if (!this.weights.has(weight)) continue
      const subset = await subsetFont(fonts[weight], used, { targetFormat: 'woff2' })
      faces.push(
        `@font-face{font-family:'JBM';src:url(data:font/woff2;base64,${subset.toString('base64')}) format('woff2');font-weight:${weight};font-style:normal;}`,
      )
    }
    const baseCss = [
      ...faces,
      "text{font-family:'JBM','JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace;}",
      '@media (prefers-reduced-motion: reduce){.a,.row,.tile,.sq,.blk,.val,.cap,.fsq,.streak,.n,.lang,.pchip,.ach,.link,.bar,.fill,.rule,.sqb{animation:none!important;opacity:1!important;transform:none!important}.sweep{display:none!important}.branch{animation:none!important;stroke-dashoffset:0!important;opacity:1!important}}',
      css,
    ].join('\n')
    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}">`,
      `<style><![CDATA[\n${baseCss}\n]]></style>`,
      defs ? `<defs>${defs}</defs>` : '',
      `<rect width="${this.w}" height="${this.h}" rx="18" fill="${this.t.card}" stroke="${this.t.border}" stroke-width="1.5"/>`,
      ...this.parts,
      '</svg>',
      '',
    ].join('\n')
    const bad = svg.match(/\b(NaN|undefined|Infinity)\b/)
    if (bad) throw new Error(`Generated SVG contains an invalid number: …${svg.slice(Math.max(0, bad.index - 120), bad.index + 120)}…`)
    return svg
  }
}

function title(cv, cmd, y = 43, size = 21) {
  const t = cv.t
  return cv.text(28, y, [{ t: '$ ', fill: t.muted, weight: 400 }, { t: cmd, fill: t.text, weight: 700 }], {
    size,
    weight: 400,
    fill: t.text,
  })
}

function sampleTag(cv) {
  const t = cv.t
  return cv.text(cv.w - 28, 38, 'Sample data', { size: 12, fill: t.muted, anchor: 'end' })
}

// Header: pixel portrait photo + name + animated pixel display.
async function headerCard(t) {
  const W = 1016
  const H = 304
  const cv = new Canvas(t, W, H)
  cv.add('<style>.sq{animation:sq 5.2s ease-in-out var(--d) infinite}.sqb{animation:sqb 8s ease-in-out var(--d) infinite}@keyframes sq{0%,100%{opacity:.35}14%{opacity:1}}@keyframes sqb{0%,100%{opacity:.45}15%{opacity:1}}</style>')
  const name = (config.headerName || config.name).toUpperCase()
  const roleLines = wrapWords(config.role || '', 31)

  // Portrait with rounded mask + subtle animated ring.
  const px = 28
  const py = 78
  const ps = 160
  const photo = await fs.readFile(path.join(root, config.photo || 'profile/avatar.jpg'))
  const png = await sharp(photo)
    .extract({ left: config.photoCrop?.left ?? 0, top: config.photoCrop?.top ?? 0, width: config.photoCrop?.size ?? 460, height: config.photoCrop?.size ?? 460 })
    .resize(ps * 2, ps * 2)
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer()
  cv.add(`<clipPath id="avatar"><rect x="${px}" y="${py}" width="${ps}" height="${ps}" rx="20"/></clipPath>`)
  cv.add(`<image href="data:image/jpeg;base64,${png.toString('base64')}" x="${px}" y="${py}" width="${ps}" height="${ps}" clip-path="url(#avatar)" preserveAspectRatio="xMidYMid slice"/>`)
  cv.add(`<rect x="${px}" y="${py}" width="${ps}" height="${ps}" rx="20" fill="none" stroke="${t.accent}" stroke-width="1.4" opacity=".55"/>`)
  cv.add(`<circle cx="${px + ps - 14}" cy="${py + 14}" r="5" fill="${t.accent}"/>`)

  // Name + tagline to the right of the portrait.
  const tx = 214
  cv.add(cv.text(tx, 128, config.name, { size: 31, weight: 700, fill: t.text }))
  cv.add(`<rect x="${tx}" y="140" width="44" height="3" rx="1.5" fill="${t.accent}"/>`)
  roleLines.forEach((line, i) => {
    cv.add(cv.text(tx, 166 + i * 21, line, { size: 14.5, fill: t.muted }))
  })
  if (config.location) {
    cv.add(cv.text(tx, 166 + roleLines.length * 21 + 8, [{ t: '// ', fill: t.accent }, { t: config.location, fill: t.muted }], { size: 12.5 }))
  }

  // Pixel display (5x7 cells) on the right side.
  const areaX = 470
  const areaW = W - 28 - areaX
  const colsPerChar = 5
  const charGap = 1
  const cols = name.length * colsPerChar + Math.max(0, name.length - 1) * charGap
  const tile = 12
  const gap = 2.6
  const step = tile + gap
  const gx = areaX + (areaW - (cols * step - gap)) / 2
  const gy = 64
  const css = []
  let ci = 0
  for (const ch of name) {
    const glyph = PIXEL_FONT[ch] ?? PIXEL_FONT[' ']
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        const x = gx + (ci * 6 + col) * step
        const y = gy + row * step
        if (glyph[row][col] === '1') {
          const delay = ci * 130 + row * 35 + col * 22
          const filled = 0.55 + 0.45 * ((row + col) / 10)
          css.push(`<rect class="sq" style="--d:${delay}ms" x="${R(x)}" y="${R(y)}" width="${tile}" height="${tile}" rx="2" fill="${t.accent}" opacity="${R(filled)}"/>`)
        } else if (name.length <= 8 || (row + col + ci) % 2 === 0) {
          css.push(`<rect x="${R(x)}" y="${R(y)}" width="${tile}" height="${tile}" rx="2" fill="${t.tile}" opacity=".7"/>`)
        }
      }
    }
    ci++
  }
  cv.add(css.join(''))
  const sub = wrapWords(config.role || config.name, 34)
  sub.forEach((line, i) => {
    cv.add(cv.text(areaX + areaW / 2, gy + 118 + i * 22, line, { size: 14.5, fill: t.text, anchor: 'middle', opacity: 0.86 }))
  })

  // Footer.
  cv.add(`<rect x="28" y="262" width="${W - 56}" height="1" fill="${t.border}" opacity=".7"/>`)
  cv.add(cv.text(28, 285, `github.com/${config.username}`, { size: 12, fill: t.muted }))
  cv.add(cv.text(W - 28, 285, 'PROFILE · 2026', { size: 12, fill: t.muted, anchor: 'end' }))
  return cv.svg()
}

// About: the reference's terminal timeline.
async function aboutCard(t, about) {
  const W = 1016
  const rowH = 38
  const top = 74
  const H = top + about.length * rowH + 26
  const cv = new Canvas(t, W, H)
  cv.add('<style>.row{animation:rise .55s ease both;animation-delay:calc(var(--i)*110ms)}.pulse{transform-box:fill-box;transform-origin:center;animation:pulse 2.4s ease-out infinite}@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@keyframes pulse{0%{transform:scale(1);opacity:.75}70%{transform:scale(2.8);opacity:0}100%{transform:scale(2.8);opacity:0}}</style>')
  cv.add(title(cv, 'cat about.txt'))
  const dotX = 42
  const lineBottom = top + (about.length - 1) * rowH - 6
  cv.add(`<rect x="${dotX - 1}" y="${top - 12}" width="2" height="${lineBottom - (top - 12)}" rx="1" fill="${t.border}"/>`)
  about.forEach((item, i) => {
    const y = top + i * rowH - 6
    const msg = String(item.message || '')
    const m = msg.match(/^([a-z]+):\s*(.*)$/i)
    const parts = m ? [{ t: m[1] + ':', fill: t.accent, weight: 700 }, { t: ' ' + m[2] }] : [{ t: msg }]
    cv.add(`<g class="row" style="--i:${i}">`)
    if (i === 0) cv.add(`<circle class="pulse" cx="${dotX}" cy="${R(y)}" r="5" fill="${t.accent}"/>`)
    cv.add(`<circle cx="${dotX}" cy="${R(y)}" r="${i === 0 ? 5 : 4}" fill="${i === 0 ? t.accent : t.border}"/>`)
    cv.add(cv.text(64, y + 5.5, parts, { size: 15, weight: 400, fill: t.text }))
    if (item.date) cv.add(cv.text(W - 28, y + 5.5, item.date, { size: 12.5, fill: t.muted, anchor: 'end' }))
    cv.add('</g>')
  })
  return cv.svg()
}

// Stack: icon tiles that wrap across the card.
async function stackCard(t, stack) {
  const W = 1016
  const pad = 28
  const chipH = 40
  const gap = 10
  const icon = 18
  const fontSize = 13.5
  const charW = fontSize * 0.6
  const placements = []
  let x = pad
  let y = 72
  for (const item of stack) {
    const w = Math.round(12 + icon + 8 + item.name.length * charW + 13)
    if (x + w > W - pad) {
      x = pad
      y += chipH + gap
    }
    placements.push({ ...item, x, y, w })
    x += w + gap
  }
  const rows = Math.floor((y - 72) / (chipH + gap)) + 1
  const H = 72 + rows * (chipH + gap) - gap + 26
  const cv = new Canvas(t, W, H)
  cv.add('<style>.tile{transform-box:fill-box;transform-origin:center;animation:tilePop .48s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*38ms);transition:opacity .2s}@keyframes tilePop{from{opacity:0;transform:scale(.86) translateY(4px)}to{opacity:1;transform:none}}</style>')
  cv.add(title(cv, 'ls stack/'))
  placements.forEach((item, i) => {
    cv.add(`<g class="tile" style="--i:${i}">`)
    cv.add(`<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${chipH}" rx="10" fill="${t.tile}" stroke="${t.border}" stroke-width="1"/>`)
    cv.add(iconSvg(item.icon, item.x + 12, item.y + (chipH - icon) / 2, icon, t.text))
    cv.add(cv.text(item.x + 12 + icon + 8, item.y + 25, item.name, { size: fontSize, weight: 400, fill: t.text }))
    cv.add('</g>')
  })
  return cv.svg()
}

// Language breakdown: segmented bar + legend.
async function languagesCard(t, card) {
  const W = 1016
  const raw = card.languages ?? []
  const total = sum(raw.map((l) => l.size)) || 1
  let langs = raw.slice(0, 6).map((l) => ({ name: l.name, size: l.size }))
  if (raw.length > 6) {
    const rest = sum(raw.slice(6).map((l) => l.size))
    langs = [...raw.slice(0, 5).map((l) => ({ name: l.name, size: l.size })), { name: 'Other', size: rest }]
  }
  if (!langs.length) langs = [{ name: 'No language data', size: 1 }]
  const rowsUsed = Math.ceil(langs.length / 2)
  const footerY = 136 + rowsUsed * 34 + 2
  const H = footerY + 50
  const cv = new Canvas(t, W, H)
  cv.add('<style>.bar{transform-box:fill-box;transform-origin:left;animation:grow 1s cubic-bezier(.2,.8,.2,1) both}.lang{animation:rise .5s ease both;animation-delay:calc(.35s + var(--i)*90ms)}@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes rise{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}</style>')
  cv.add(title(cv, 'cat languages.json'))
  const bx = 28
  const by = 76
  const bw = W - 56
  const bh = 22
  cv.add(`<clipPath id="barclip"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="11"/></clipPath>`)
  cv.add('<g clip-path="url(#barclip)">')
  let cx = bx
  langs.forEach((l, i) => {
    const w = (l.size / total) * bw
    const color = /^#[0-9a-f]{6}$/i.test(l.color || '') ? l.color : t.lang[i % t.lang.length]
    if (w > 0.4) cv.add(`<rect class="bar" style="animation-delay:${i * 80}ms" x="${R(cx)}" y="${by}" width="${R(Math.max(w, 1))}" height="${bh}" fill="${color}"/>`)
    cx += w
  })
  cv.add('</g>')
  cv.add(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="11" fill="none" stroke="${t.border}" stroke-width="1" opacity=".55"/>`)
  const colW = (bw - 28) / 2
  langs.forEach((l, i) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    const lx = bx + col * (colW + 28)
    const ly = 136 + row * 34
    const pct = (l.size / total) * 100
    const color = /^#[0-9a-f]{6}$/i.test(l.color || '') ? l.color : t.lang[i % t.lang.length]
    cv.add(`<g class="lang" style="--i:${i}">`)
    cv.add(`<circle cx="${R(lx + 6)}" cy="${R(ly - 5)}" r="6" fill="${color}"/>`)
    cv.add(cv.text(lx + 22, ly, l.name, { size: 15, weight: 700 }))
    cv.add(cv.text(lx + colW, ly, pct.toFixed(1) + '%', { size: 15, fill: t.muted, anchor: 'end' }))
    cv.add('</g>')
  })
  cv.add(`<rect x="28" y="${R(footerY)}" width="${bw}" height="1" fill="${t.border}" opacity=".7"/>`)
  cv.add(cv.text(28, R(footerY + 21), `${raw.length || 1} language${raw.length === 1 ? '' : 's'} · by code size in public repos`, { size: 12, fill: t.muted }))
  return cv.svg()
}

// Small numeric stat card (half-width, used in 2x2 rows).
async function statCard(t, card) {
  const W = 497
  const H = 176
  const cv = new Canvas(t, W, H)
  cv.add('<style>.val{transform-box:fill-box;transform-origin:left;animation:valIn .7s cubic-bezier(.2,.8,.2,1) both}.rule{transform-box:fill-box;transform-origin:left;animation:grow .8s .18s cubic-bezier(.2,.8,.2,1) both}@keyframes valIn{from{opacity:0;transform:translateY(12px) scale(.96)}to{opacity:1;transform:none}}@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}</style>')
  const cmd = card.command || `stat ${card.key}`
  const size = Math.min(19, Math.floor(((W - 28 - 88) / ((cmd.length + 2) * 0.6)) * 10) / 10)
  cv.add(title(cv, cmd, 41, size))
  cv.add(cv.text(28, 112, String(card.value), { size: 54, weight: 700, fill: t.text, extra: 'class="val"' }))
  cv.add(cv.text(28, 142, card.label, { size: 15.5, fill: t.text, opacity: 0.88 }))
  if (card.sub) cv.add(cv.text(W - 28, 142, card.sub, { size: 11.5, fill: t.muted, anchor: 'end' }))
  cv.add(`<rect x="28" y="${H - 22}" width="86" height="4" rx="2" fill="${t.accent}" class="rule"/>`)
  if (card.icon) {
    cv.add(`<rect x="${W - 70}" y="26" width="42" height="42" rx="11" fill="${t.tile}" stroke="${t.border}"/>`)
    cv.add(iconSvg(card.icon, W - 58, 38, 18, t.accent))
  }
  return cv.svg()
}

// Trophy-style achievement tiles.
async function achievementCard(t, achievements) {
  const W = 1016
  const pad = 28
  const gap = 16
  const cols = 4
  const tileW = (W - pad * 2 - gap * (cols - 1)) / cols
  const tileH = 116
  const H = 70 + tileH + 28
  const cv = new Canvas(t, W, H)
  cv.add('<style>.ach{animation:rise .55s ease both;animation-delay:calc(var(--i)*100ms)}.fill{transform-box:fill-box;transform-origin:left;animation:grow 1.1s .2s cubic-bezier(.2,.8,.2,1) both}@keyframes rise{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}</style>')
  cv.add(title(cv, 'du -sh achievements/'))
  achievements.forEach((a, i) => {
    const x = pad + i * (tileW + gap)
    const y = 70
    cv.add(`<g class="ach" style="--i:${i}">`)
    cv.add(`<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="14" fill="${t.tile}" stroke="${t.border}" stroke-width="1"/>`)
    cv.add(`<rect x="${x + 14}" y="${y + 14}" width="32" height="32" rx="9" fill="${t.chip}"/>`)
    cv.add(iconSvg(a.icon || 'custom:ocr', x + 21, y + 21, 18, t.accent))
    cv.add(cv.text(x + 54, y + 34, a.title, { size: 14.5, weight: 700, fill: t.text }))
    cv.add(cv.text(x + 14, y + 70, a.line1, { size: 11.5, fill: t.muted }))
    cv.add(cv.text(x + 14, y + 86, a.line2, { size: 11.5, fill: t.muted }))
    cv.add(`<rect x="${x + 14}" y="${y + 97}" width="${tileW - 28}" height="5" rx="2.5" fill="${t.empty}"/>`)
    cv.add(`<rect class="fill" style="animation-delay:${200 + i * 90}ms" x="${x + 14}" y="${y + 97}" width="${R((tileW - 28) * Math.min(1, Math.max(0.08, a.progress)))}" height="5" rx="2.5" fill="${t.accent}"/>`)
    cv.add('</g>')
  })
  return cv.svg()
}

// Project card: one per repo.
async function projectCard(t, card, index) {
  const W = 1016
  const H = 260
  const cv = new Canvas(t, W, H)
  cv.add('<style>.pchip{animation:rise .45s ease both;animation-delay:calc(var(--i)*70ms)}@keyframes rise{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}</style>')
  cv.add(title(cv, `gh repo view ${card.repo || card.name}`))
  const lc = LANG_DOT[card.language] || t.accent
  cv.add(cv.text(28, 106, card.name, { size: 36, weight: 700, fill: t.text }))
  if (card.language) {
    const pillW = 22 + card.language.length * 8.6 + 14
    cv.add(`<rect x="${W - 28 - pillW}" y="78" width="${R(pillW)}" height="30" rx="15" fill="${t.tile}" stroke="${t.border}"/>`)
    cv.add(`<circle cx="${R(W - 28 - pillW + 15)}" cy="93" r="5" fill="${lc}"/>`)
    cv.add(cv.text(W - 28 - 13, 98, card.language, { size: 13.5, fill: t.text, anchor: 'end' }))
  }
  const lines = wrapWords(card.description || '', 92)
  lines.slice(0, 2).forEach((line, i) => {
    cv.add(cv.text(28, 138 + i * 21, line, { size: 15, fill: t.muted }))
  })
  let cx = 28
  const pad = 11
  const fontSize = 12
  ;(card.tags || []).forEach((tag, i) => {
    const w = Math.round(tag.length * fontSize * 0.6 + pad * 2)
    cv.add(`<g class="pchip" style="--i:${i}">`)
    cv.add(`<rect x="${cx}" y="186" width="${w}" height="28" rx="14" fill="${t.chip}"/>`)
    cv.add(cv.text(cx + pad, 204.5, tag, { size: fontSize, fill: t.text }))
    cv.add('</g>')
    cx += w + 8
  })
  cv.add(`<rect x="28" y="232" width="${W - 56}" height="1" fill="${t.border}" opacity=".7"/>`)
  const linkText = card.url.replace(/^https?:\/\//, '')
  cv.add(cv.text(28, 251, linkText, { size: 11.5, fill: t.muted }))
  const stars = card.stars
  let rightText = 'View repository'
  if (stars != null) rightText = `${fmt(stars)} star${stars === 1 ? '' : 's'} · View repository`
  cv.add(cv.text(W - 28, 251, rightText, { size: 11.5, fill: t.accent, anchor: 'end' }))
  return cv.svg()
}

// Contact / footer card.
async function footerCard(t, links) {
  const W = 1016
  const H = 244
  const cv = new Canvas(t, W, H)
  cv.add('<style>.link{animation:rise .5s ease both;animation-delay:calc(.15s + var(--i)*90ms)}.link rect{transition:opacity .2s}.dot{animation:blink 2.4s ease-in-out infinite}@keyframes rise{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}@keyframes blink{0%,100%{opacity:.35}50%{opacity:1}}</style>')
  cv.add(title(cv, 'cat contact.txt'))
  cv.add(cv.text(28, 80, 'Got a project, an idea, or just want to say hi?', { size: 16.5, fill: t.text, weight: 700 }))
  const second = wrapWords('Email is the quickest way to reach me — or find me on the links below.', 92)
  second.forEach((line, i) => cv.add(cv.text(28, 104 + i * 19, line, { size: 14, fill: t.muted })))
  const pad = 28
  const gap = 14
  const n = Math.max(1, links.length)
  const bw = (W - pad * 2 - gap * (n - 1)) / n
  const by = 142
  const bh = 64
  links.forEach((link, i) => {
    const x = pad + i * (bw + gap)
    cv.add(`<g class="link" style="--i:${i}">`)
    cv.add(`<a href="${escAttr(link.url)}">`)
    cv.add(`<rect x="${R(x)}" y="${by}" width="${R(bw)}" height="${bh}" rx="14" fill="${t.tile}" stroke="${t.border}" stroke-width="1.2"/>`)
    cv.add(iconSvg(link.icon, x + 16, by + 21, 22, t.text))
    cv.add(cv.text(x + 48, by + 37, link.label, { size: 15, weight: 700, fill: t.text }))
    cv.add(`<path d="M${R(x + bw - 30)} ${R(by + bh - 22)}L${R(x + bw - 18)} ${R(by + bh - 34)}M${R(x + bw - 30)} ${R(by + bh - 34)}H${R(x + bw - 18)}V${R(by + bh - 22)}" fill="none" stroke="${t.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`)
    cv.add('</a>')
    cv.add('</g>')
  })
  cv.add(`<circle class="dot" cx="34" cy="228" r="4" fill="${t.accent}"/>`)
  cv.add(cv.text(46, 232, `designed & built with curiosity · @${config.username}`, { size: 11.5, fill: t.muted }))
  cv.add(cv.text(W - 28, 232, 'Vietnam · GMT+7', { size: 11.5, fill: t.muted, anchor: 'end' }))
  return cv.svg()
}

// ---------------------------------------------------------------------------
// Data (real when profile/data/github.json exists, sample otherwise)
// ---------------------------------------------------------------------------
const SAMPLE = {
  sample: true,
  stats: { commits: 486, stars: 12, repos: 4, followers: 9, prs: 6, issues: 3 },
  languages: [
    { name: 'JavaScript', size: 620 },
    { name: 'Python', size: 270 },
    { name: 'HTML', size: 110 },
  ],
  repositories: [],
}

let data = SAMPLE
try {
  const parsed = JSON.parse(await fs.readFile(dataFile, 'utf8'))
  data = { ...SAMPLE, ...parsed, sample: false, stats: { ...SAMPLE.stats, ...(parsed.stats || {}) } }
} catch {
  console.warn('profile/data/github.json not found — rendering with sample data.')
}
const stats = data.stats
const languageList = (data.languages || []).filter((l) => l.size > 0)
const langs = languageList.length ? languageList : SAMPLE.languages

function buildStatCards(t) {
  return [
    { key: 'commits', command: 'git rev-list --count HEAD', value: fmt(stats.commits ?? 0), label: 'commits this year', sub: 'public contributions', icon: 'simple:siGit' },
    { key: 'stars', command: 'gh repo list --json stargazerCount', value: fmt(stats.stars ?? 0), label: 'stars earned', sub: `across ${stats.repos ?? 0} public repos`, icon: 'custom:star' },
    { key: 'repos', command: 'gh repo list --limit 100', value: fmt(stats.repos ?? 0), label: 'public repositories', sub: `${fmt(stats.followers ?? 0)} followers`, icon: 'simple:siGithub' },
    { key: 'followers', command: 'gh api user/followers', value: fmt(stats.followers ?? 0), label: 'followers', sub: 'on GitHub', icon: 'custom:people' },
  ]
}

function buildAchievements() {
  const stars = Number(stats.stars) || 0
  const commits = Number(stats.commits) || 0
  const repos = Number(stats.repos) || 0
  const nLangs = langs.length
  return [
    { title: stars >= 10 ? `★ ${fmt(stars)} stars` : `★ ${fmt(stars)} star${stars === 1 ? '' : 's'}`, line1: 'stargazers', line2: 'across public repos', progress: stars / 10, icon: 'custom:star' },
    { title: `${fmt(commits)} commits`, line1: 'contributions', line2: 'in the last year', progress: commits / 500, icon: 'simple:siGit' },
    { title: `${fmt(repos)} public repo${repos === 1 ? '' : 's'}`, line1: 'shipping in public', line2: 'and still counting', progress: repos / 10, icon: 'simple:siGithub' },
    { title: `${nLangs} language${nLangs === 1 ? '' : 's'}`, line1: 'tools in the belt', line2: 'from OCR to Android', progress: nLangs / 8, icon: 'custom:ocr' },
  ]
}

function buildProjects() {
  return (config.projects || []).map((p) => {
    const repo = p.url.split('/').filter(Boolean).pop()
    const match = (data.repositories || []).find((r) => r.name === repo)
    return { ...p, repo, stars: match?.stars ?? p.stars }
  })
}

// ---------------------------------------------------------------------------
// Render every card in both themes.
// ---------------------------------------------------------------------------
await fs.mkdir(cardsDir, { recursive: true })
const rendered = []
const usedStyles = new Map()
function addCard(name, builder) {
  rendered.push({ name, builder })
}

addCard('header', (t) => headerCard(t))
addCard('about', (t) => aboutCard(t, config.about || []))
addCard('stack', (t) => stackCard(t, config.stack || []))
addCard('languages', (t) => languagesCard(t, { languages: langs }))
for (const card of buildStatCards(THEMES.light)) addCard(`stat-${card.key}`, (t) => statCard(t, card))
addCard('achievements', (t) => achievementCard(t, buildAchievements()))
for (const p of buildProjects()) addCard(`project-${p.repo.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase()}`, (t) => projectCard(t, p))
addCard('footer', (t) => footerCard(t, config.links || []))

const versions = new Map()
for (const { name, builder } of rendered) {
  for (const themeName of ['light', 'dark']) {
    const t = THEMES[themeName]
    const svg = await builder(t)
    await fs.writeFile(path.join(cardsDir, `${name}-${themeName}.svg`), svg)
    if (themeName === 'light') versions.set(name, crypto.createHash('sha1').update(svg).digest('hex').slice(0, 8))
  }
  usedStyles.set(name, true)
  console.log(`rendered ${name} (${THEMES.light.name} + ${THEMES.dark.name})`)
}

// Remove stale SVGs from previous renders.
for (const file of await fs.readdir(cardsDir)) {
  if (!file.endsWith('.svg')) continue
  const name = file.replace(/-(light|dark)\.svg$/, '')
  if (!usedStyles.has(name)) {
    await fs.rm(path.join(cardsDir, file))
    console.log(`removed stale ${file}`)
  }
}

// ---------------------------------------------------------------------------
// README
// ---------------------------------------------------------------------------
function picture(name, alt, width = '100%') {
  const v = versions.get(name) ? `?v=${versions.get(name)}` : ''
  return `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg${v}">\n  <img src="profile/cards/${name}-light.svg${v}" alt="${escAttr(alt)}" width="${width}">\n</picture>`
}
const pairs = []
const statNames = buildStatCards(THEMES.light).map((c) => `stat-${c.key}`)
for (let i = 0; i < statNames.length; i += 2) {
  pairs.push(
    `<table>\n  <tr>\n    <td width="50%">\n${picture(statNames[i], 'Contribution stat')}\n    </td>\n    <td width="50%">\n${picture(statNames[i + 1], 'Contribution stat')}\n    </td>\n  </tr>\n</table>`,
  )
}
const projectBlocks = buildProjects().map((p) => picture(`project-${p.repo.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase()}`, `${p.name} repository`))

const readme = [
  `<!-- Generated by profile/render.mjs — edit profile/config.json instead. -->`,
  picture('header', `${config.name} — ${config.role}`),
  '',
  picture('about', 'About me'),
  '',
  picture('stack', 'Stack'),
  '',
  picture('languages', 'Language breakdown'),
  '',
  ...pairs.flatMap((p) => [p, '']),
  '',
  picture('achievements', 'Achievements'),
  '',
  ...projectBlocks.flatMap((p) => [p, '']),
  '',
  picture('footer', 'Contact links'),
  '',
].join('\n')
await fs.writeFile(path.join(root, 'README.md'), readme)
console.log('wrote README.md')
if (data.sample) console.log('note: sample data used — run fetch.mjs with GITHUB_TOKEN for live numbers')
