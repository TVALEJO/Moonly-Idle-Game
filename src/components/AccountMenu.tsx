import { ChevronDown, LogOut, Plus, RefreshCw, Settings, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { addAccount, logout, reconnect, selectAccount, useStore } from '../store'
import type { Account } from '../types'
import { connTone, StatusPill } from './StatusPill'

function Avatar({ account, size = 34 }: { account: Account; size?: number }) {
  const letter = (account.personaName ?? account.accountName ?? '?').slice(0, 1).toUpperCase()
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      {letter}
      <span className={`avatar-dot ${connTone(account)}`} />
    </span>
  )
}

/** Bottom-of-sidebar account switcher: current account, others, add / disconnect / remove. */
export function AccountMenu({ account }: { account: Account }) {
  const t = useT()
  const accounts = useStore((s) => s.accounts)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])

  const others = accounts.filter((a) => a.slot !== account.slot)

  return (
    <div className="acc-menu" ref={box}>
      {open && (
        <div className="acc-pop">
          <div className="acc-pop-head">
            <Avatar account={account} size={38} />
            <div className="acc-pop-who">
              <strong>{account.personaName ?? account.accountName}</strong>
              <StatusPill account={account} />
            </div>
          </div>

          {others.length > 0 && (
            <div className="acc-pop-list">
              {others.map((a) => (
                <button
                  key={a.slot}
                  className="acc-pop-item"
                  onClick={() => {
                    selectAccount(a.slot)
                    setOpen(false)
                  }}
                >
                  <Avatar account={a} size={26} />
                  <span>{a.personaName ?? a.accountName ?? t('side.newAccount')}</span>
                  {a.idling.length > 0 && <span className="acc-badge">{a.idling.length}</span>}
                </button>
              ))}
            </div>
          )}

          <div className="acc-pop-actions">
            <button
              onClick={() => {
                addAccount()
                setOpen(false)
              }}
            >
              <Plus size={15} /> {t('acc.add')}
            </button>
            {account.conn === 'offline' && account.accountName && (
              <button onClick={() => reconnect(account.slot)}>
                <RefreshCw size={15} /> {t('top.reconnect')}
              </button>
            )}
            <button onClick={() => logout(account.slot, false)} title={t('top.disconnectTip')}>
              <LogOut size={15} /> {t('top.disconnect')}
            </button>
            <button
              className="danger"
              onClick={() => {
                if (confirm(t('top.removeConfirm', { name: account.accountName ?? '' }))) {
                  setOpen(false)
                  logout(account.slot, true)
                }
              }}
            >
              <Trash2 size={15} /> {t('top.remove')}
            </button>
          </div>
        </div>
      )}

      <button className="acc-current" onClick={() => setOpen((o) => !o)}>
        <Avatar account={account} />
        <span className="acc-current-name">{account.personaName ?? account.accountName}</span>
        <ChevronDown size={16} className={open ? 'flip' : ''} />
      </button>
      <button className="icon-round" title={t('acc.settings')} disabled>
        <Settings size={17} />
      </button>
    </div>
  )
}
