import { useT } from '../i18n'
import type { Account } from '../types'

export function connTone(a: Account): 'ok' | 'busy' | 'idle' | 'off' {
  if (a.conn === 'online') return a.idling.length > 0 ? 'busy' : 'ok'
  if (a.conn === 'offline') return 'off'
  return 'idle'
}

export function StatusPill({ account }: { account: Account }) {
  const t = useT()
  const tone = connTone(account)
  let label = t(`status.${account.conn}`)
  if (tone === 'busy') label = t('status.idle', { n: account.idling.length })
  if (account.conn === 'reconnecting' && account.reconnectIn) label += ` (${account.reconnectIn}s)`
  return (
    <span className={`pill ${tone}`}>
      <span className="dot" />
      {label}
    </span>
  )
}
