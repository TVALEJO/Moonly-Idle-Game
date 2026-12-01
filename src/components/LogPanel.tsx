import { useEffect, useRef } from 'react'
import { useT } from '../i18n'
import type { Account } from '../types'

export function LogPanel({ account }: { account: Account }) {
  const t = useT()
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [account.logs.length])

  return (
    <section className="log">
      {account.logs.length === 0 && <p className="muted">{t('log.empty')}</p>}
      {account.logs.map((l, i) => (
        <div key={i} className={`log-line ${l.level}`}>
          <time>{new Date(l.t).toLocaleTimeString()}</time>
          <span className="lvl">{l.level}</span>
          <span>{l.message}</span>
        </div>
      ))}
      <div ref={end} />
    </section>
  )
}
