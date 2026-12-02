import { MAX_BACKGROUND_DIM } from '@/shared/stores/customBackgroundStore'

// Keeps text readable on a custom background. The image sits under a layer of the theme's canvas
// colour (`--background`) at `dim` % opacity; this works out how light the result gets and so how
// much dimming a picture needs before the app's light text reads well on it.

type Rgb = [number, number, number]

// WCAG's minimum contrast for normal text (AA).
export const READABLE_CONTRAST = 4.5

// The app's body text colour on dark themes (HeroUI's dark `--foreground` is close to white).
const TEXT: Rgb = [250, 250, 250]

// Pixels sampled per image: enough to catch bright regions, cheap to re-check on every slider move.
const SAMPLE_SIZE = 48

// The brightest parts are what makes text hard to read, so the check uses the 90th percentile of
// lightness instead of the average (a dark photo with a bright sky still needs dimming).
const PERCENTILE = 0.9

function channelToLinear(channel: number) {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance([r, g, b]: Rgb) {
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b)
}

function contrast(a: number, b: number) {
  const [light, dark] = a > b ? [a, b] : [b, a]
  return (light + 0.05) / (dark + 0.05)
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image failed to load'))
    image.src = src
  })
}

// Any CSS colour (the themes use `oklch()`) as RGB, by letting a canvas resolve it.
export function resolveCssColor(color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const context = canvas.getContext('2d')
  if (!context) return [11, 12, 14] as Rgb
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data
  return [r, g, b] as Rgb
}

export function themeCanvasColor() {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--background').trim()
  return resolveCssColor(value || '#0b0c0e')
}

// A small, downscaled copy of the image's pixels.
export async function sampleImage(dataUrl: string) {
  const image = await loadImage(dataUrl)
  const canvas = document.createElement('canvas')
  canvas.width = SAMPLE_SIZE
  canvas.height = SAMPLE_SIZE
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return [] as Rgb[]
  context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
  const { data } = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
  const pixels: Rgb[] = []
  for (let i = 0; i < data.length; i += 4) {
    pixels.push([data[i], data[i + 1], data[i + 2]])
  }
  return pixels
}

// Contrast between the app's text and the background as it renders: each sampled pixel blended
// with the canvas colour the way the browser composites the dimming layer.
export function textContrast(pixels: Rgb[], dim: number, canvas: Rgb) {
  if (pixels.length === 0) return Number.POSITIVE_INFINITY
  const alpha = dim / 100
  const lightness = pixels
    .map(pixel => luminance([0, 1, 2].map(i => pixel[i] * (1 - alpha) + canvas[i] * alpha) as Rgb))
    .sort((a, b) => a - b)
  const bright =
    lightness[Math.min(lightness.length - 1, Math.floor(lightness.length * PERCENTILE))]
  return contrast(luminance(TEXT), bright)
}

// The least dimming (in steps of 5 %) that makes text readable, capped at the maximum allowed.
export function minimumReadableDim(pixels: Rgb[], canvas: Rgb) {
  for (let dim = 0; dim < MAX_BACKGROUND_DIM; dim += 5) {
    if (textContrast(pixels, dim, canvas) >= READABLE_CONTRAST) return dim
  }
  return MAX_BACKGROUND_DIM
}
