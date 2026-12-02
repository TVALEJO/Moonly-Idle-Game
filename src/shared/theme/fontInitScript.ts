import { FONT_STORAGE_KEY } from './applyFont'
import { DEFAULT_FONT, FONT_SIZE_SCALE, FONT_STACKS } from './font'

// Builds a pre-hydration inline `<script>` body for `_document.tsx`: reads the last-applied font
// key from `localStorage` synchronously (before React mounts) and writes `--font-sans` (and
// `--font-size-scale` where needed), so the first frame already uses the right font.
// `useAppearance.ts` reconciles it with the saved settings once mounted.
export function buildFontInitScript() {
  const stacksJson = JSON.stringify(FONT_STACKS)
  const scaleJson = JSON.stringify(FONT_SIZE_SCALE)
  return `(function(){try{var key=localStorage.getItem(${JSON.stringify(FONT_STORAGE_KEY)});if(!key||key===${JSON.stringify(DEFAULT_FONT)})return;var stack=${stacksJson}[key];if(!stack)return;var html=document.documentElement;html.style.setProperty('--font-sans',stack);var scale=${scaleJson}[key];if(scale!==undefined)html.style.setProperty('--font-size-scale',String(scale));}catch(e){}})();`
}
