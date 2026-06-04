// ── Output dimensions ────────────────────────────────────────────────────────

export const TARGET_W = 750
export const TARGET_H = 1050

const BORDER_TOP    = 130
const BORDER_RIGHT  = 80
const BORDER_BOTTOM = 130
const BORDER_LEFT   = 80

export const OUTPUT_W = TARGET_W + BORDER_LEFT + BORDER_RIGHT   // 910
export const OUTPUT_H = TARGET_H + BORDER_TOP  + BORDER_BOTTOM  // 1310

const QUALITY      = 0.88
const WHITE_THRESH = 232  // above this in all channels = background
const PAD          = 12   // extra px around each detected card

// ── Public API ───────────────────────────────────────────────────────────────

export interface ProcessedCard {
  blob: Blob
  width: number
  height: number
}

/**
 * Process a PNG file — works for both:
 *   • Single-card scans  → returns [card]
 *   • Multi-card sheets  → returns [card1, card2, …] in reading order
 */
export async function processFile(file: File): Promise<ProcessedCard[]> {
  const img = await loadImage(file)
  const src = imgToCanvas(img)
  const imageData = src.getContext('2d')!.getImageData(0, 0, src.width, src.height)

  const regions = detectCardRegions(imageData, src.width, src.height)
  if (!regions.length) throw new Error('No cards detected — ensure the background is white')

  const results: ProcessedCard[] = []
  for (const region of regions) {
    results.push(await processRegion(src, region))
  }
  return results
}

// ── Card region detection ────────────────────────────────────────────────────

interface Rect { x: number; y: number; w: number; h: number }
interface Band { start: number; end: number }

function detectCardRegions(d: ImageData, width: number, height: number): Rect[] {
  const { data } = d

  // Binary mask — 1 = non-white pixel
  const mask = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]
    if (r < WHITE_THRESH || g < WHITE_THRESH || b < WHITE_THRESH) mask[i] = 1
  }

  // Row projection: sum of non-white pixels per row
  const rowProf = new Int32Array(height)
  for (let y = 0; y < height; y++) {
    let s = 0
    for (let x = 0; x < width; x++) s += mask[y * width + x]
    rowProf[y] = s
  }

  const rowMinPx  = Math.max(10, width * 0.015)
  const rowMinLen = Math.max(20, height * 0.03)
  const rowBands  = findBands(rowProf, height, rowMinPx, rowMinLen)

  const regions: Rect[] = []

  for (const rb of rowBands) {
    // Column projection within this row band
    const colProf = new Int32Array(width)
    for (let y = rb.start; y < rb.end; y++)
      for (let x = 0; x < width; x++)
        colProf[x] += mask[y * width + x]

    const bandH     = rb.end - rb.start
    const colMinPx  = Math.max(5, bandH * 0.015)
    const colMinLen = Math.max(20, width * 0.03)
    const colBands  = findBands(colProf, width, colMinPx, colMinLen, 25)

    for (const cb of colBands) {
      const x  = Math.max(0, cb.start - PAD)
      const y  = Math.max(0, rb.start - PAD)
      const x2 = Math.min(width,  cb.end + PAD)
      const y2 = Math.min(height, rb.end + PAD)
      const w  = x2 - x
      const h  = y2 - y

      // Accept only card-shaped regions (portrait, within ±30% of 5:7)
      const ratio     = w / h
      const cardRatio = TARGET_W / TARGET_H  // ≈ 0.714
      if (ratio > cardRatio * 0.70 && ratio < cardRatio * 1.30 && w > 80 && h > 80) {
        regions.push({ x, y, w, h })
      }
    }
  }

  // Sort into reading order: top → bottom, then left → right
  const rowTolerance = height * 0.05
  regions.sort((a, b) => {
    if (Math.abs(a.y - b.y) > rowTolerance) return a.y - b.y
    return a.x - b.x
  })

  return regions
}

function findBands(profile: Int32Array, len: number, minVal: number, minLen: number, maxGap = 0): Band[] {
  const bands: Band[] = []
  let inBand = false
  let start = 0
  let gapStart = -1
  for (let i = 0; i < len; i++) {
    if (!inBand) {
      if (profile[i] > minVal) { inBand = true; start = i; gapStart = -1 }
    } else {
      if (profile[i] > minVal) {
        gapStart = -1  // content resumed — cancel gap
      } else {
        if (gapStart === -1) gapStart = i
        if (i - gapStart >= maxGap) {
          // gap too wide — close band at where gap started
          inBand = false
          if (gapStart - start >= minLen) bands.push({ start, end: gapStart })
          gapStart = -1
        }
      }
    }
  }
  if (inBand) {
    const end = gapStart !== -1 ? gapStart : len
    if (end - start >= minLen) bands.push({ start, end })
  }
  return bands
}

// ── Per-card processing ──────────────────────────────────────────────────────

async function processRegion(src: HTMLCanvasElement, region: Rect): Promise<ProcessedCard> {
  let card = cropCanvas(src, region)

  // Detect and correct slight rotation
  const cd  = card.getContext('2d')!.getImageData(0, 0, card.width, card.height)
  const ang = detectRotation(cd)

  if (Math.abs(ang) > 0.15) {
    card = rotateCanvas(card, ang)
    // Trim white margins introduced by rotation
    const rd    = card.getContext('2d')!.getImageData(0, 0, card.width, card.height)
    const tight = findTightBounds(rd, card.width, card.height)
    if (tight) card = cropCanvas(card, tight)
  }

  // Compose output: white canvas + card always filling the full target area
  const out  = document.createElement('canvas')
  out.width  = OUTPUT_W
  out.height = OUTPUT_H
  const octx = out.getContext('2d')!
  octx.fillStyle = '#ffffff'
  octx.fillRect(0, 0, OUTPUT_W, OUTPUT_H)
  octx.imageSmoothingEnabled = true
  octx.imageSmoothingQuality = 'high'
  // Contain scaling: fit card within TARGET, preserving aspect ratio (never squish)
  const scale = Math.min(TARGET_W / card.width, TARGET_H / card.height)
  const dw = Math.round(card.width  * scale)
  const dh = Math.round(card.height * scale)
  const dx = BORDER_LEFT + Math.round((TARGET_W - dw) / 2)
  const dy = BORDER_TOP  + Math.round((TARGET_H - dh) / 2)
  octx.drawImage(card, dx, dy, dw, dh)

  const blob = await canvasToBlob(out, QUALITY)
  return { blob, width: OUTPUT_W, height: OUTPUT_H }
}

// ── Utilities ────────────────────────────────────────────────────────────────

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload  = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to load image')) }
    img.src = url
  })
}

function imgToCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width  = img.naturalWidth
  c.height = img.naturalHeight
  c.getContext('2d')!.drawImage(img, 0, 0)
  return c
}

function cropCanvas(c: HTMLCanvasElement, r: Rect): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width  = r.w
  out.height = r.h
  out.getContext('2d')!.drawImage(c, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h)
  return out
}

function rotateCanvas(c: HTMLCanvasElement, angleDeg: number): HTMLCanvasElement {
  const rad = -angleDeg * Math.PI / 180
  const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad))
  const w   = Math.ceil(c.width * cos + c.height * sin)
  const h   = Math.ceil(c.width * sin + c.height * cos)
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  const ctx = out.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.translate(w / 2, h / 2)
  ctx.rotate(rad)
  ctx.drawImage(c, -c.width / 2, -c.height / 2)
  return out
}

function findTightBounds(d: ImageData, width: number, height: number): Rect | null {
  const { data } = d
  let minX = width, maxX = 0, minY = height, maxY = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i] < WHITE_THRESH || data[i+1] < WHITE_THRESH || data[i+2] < WHITE_THRESH) {
        if (x < minX) minX = x; if (x > maxX) maxX = x
        if (y < minY) minY = y; if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX) return null
  const x = Math.max(0, minX - PAD), y = Math.max(0, minY - PAD)
  return { x, y, w: Math.min(width, maxX + PAD) - x, h: Math.min(height, maxY + PAD) - y }
}

function detectRotation(d: ImageData): number {
  const { data, width, height } = d
  const samples = 30
  const step    = Math.max(1, Math.floor(width / samples))
  const pts: [number, number][] = []
  for (let xi = 0; xi < samples; xi++) {
    const col = xi * step
    for (let row = 0; row < Math.round(height * 0.5); row++) {
      const i = (row * width + col) * 4
      if (data[i] < WHITE_THRESH || data[i+1] < WHITE_THRESH || data[i+2] < WHITE_THRESH) {
        pts.push([col, row]); break
      }
    }
  }
  if (pts.length < 4) return 0
  const n = pts.length
  let sx = 0, sy = 0, sxy = 0, sx2 = 0
  for (const [x, y] of pts) { sx += x; sy += y; sxy += x * y; sx2 += x * x }
  const den = n * sx2 - sx * sx
  if (Math.abs(den) < 1e-6) return 0
  const slope = (n * sxy - sx * sy) / den
  const deg   = Math.atan(slope) * 180 / Math.PI
  return Math.abs(deg) <= 10 ? deg : 0
}

function canvasToBlob(c: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    c.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('WebP export failed')),
      'image/webp',
      quality
    )
  })
}
