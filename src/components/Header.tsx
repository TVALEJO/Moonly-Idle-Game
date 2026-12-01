import { getCurrentWindow } from '@tauri-apps/api/window'
import { Minus, Search, Square, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useT } from '../i18n'
import { Brand } from './Brand'

function win() {
  try {
    return getCurrentWindow()
  } catch {
    return null // plain browser preview
  }
}

/** Dashboard top bar: brand, global search (Ctrl+K) and the window buttons, all on one draggable strip. */
export function Header({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  const w = win()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className="header" data-tauri-drag-region onDoubleClick={(e) => e.target === e.currentTarget && w?.toggleMaximize()}>
      <div className="header-brand" data-tauri-drag-region>
        <Brand />
      </div>

      <label className="search-pill">
        <Search size={16} />
        <input
          ref={input}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && onQuery('')}
          placeholder={t('header.search')}
          spellCheck={false}
        />
        <kbd>Ctrl K</kbd>
      </label>

      <div className="win-btns">
        <button className="win-btn" title={t('win.minimize')} onClick={() => w?.minimize()}>
          <Minus size={15} strokeWidth={1.6} />
        </button>
        <button className="win-btn" title={t('win.maximize')} onClick={() => w?.toggleMaximize()}>
          <Square size={12} strokeWidth={1.6} />
        </button>
        <button className="win-btn close" title={t('win.close')} onClick={() => w?.close()}>
          <X size={16} strokeWidth={1.6} />
        </button>
      </div>
    </header>
  )
}
