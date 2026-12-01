import { getCurrentWindow } from '@tauri-apps/api/window'
import { useT } from '../i18n'

/**
 * Frameless window chrome. Transparent, so it blends into whatever is behind it:
 * the drag strip covers the top edge and the window buttons sit at the top right.
 */
function win() {
  try {
    return getCurrentWindow()
  } catch {
    return null // plain browser preview
  }
}

export function Titlebar() {
  const t = useT()
  const w = win()

  return (
    <div className="titlebar" data-tauri-drag-region onDoubleClick={() => w?.toggleMaximize()}>
      <div className="win-btns">
        <button className="win-btn" title={t('win.minimize')} onClick={() => w?.minimize()}>
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden>
            <path d="M0 5h10" stroke="currentColor" strokeWidth="1" />
          </svg>
        </button>
        <button className="win-btn" title={t('win.maximize')} onClick={() => w?.toggleMaximize()}>
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden>
            <rect x="0.5" y="0.5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>
        </button>
        <button className="win-btn close" title={t('win.close')} onClick={() => w?.close()}>
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden>
            <path d="M0 0l10 10M10 0L0 10" stroke="currentColor" strokeWidth="1" />
          </svg>
        </button>
      </div>
    </div>
  )
}
