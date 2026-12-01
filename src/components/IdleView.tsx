import { Gamepad2, Square, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useT } from '../i18n'
import { setIdle, stopIdle } from '../store'
import type { Account, Game } from '../types'
import { GameCard } from './GameCard'

function useElapsed(since?: number) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!since) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [since])
  if (!since) return '00:00'
  const s = Math.max(0, Math.floor((now - since) / 1000))
  const hh = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return hh > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`
}

export function IdleView({ account, onGoGames }: { account: Account; onGoGames: () => void }) {
  const t = useT()
  const { slot, idling, idleStartedAt, games } = account
  const elapsed = useElapsed(idleStartedAt)

  const byId = useMemo(() => new Map((games ?? []).map((g) => [g.appId, g])), [games])
  const list: Game[] = idling.map(
    (id) => byId.get(id) ?? { appId: id, name: `App ${id}`, playtimeMinutes: 0, iconHash: '', lastPlayed: 0 },
  )

  return (
    <div className="page">
      <div className="run-head">
        <strong>{t('idle.title')}</strong>
        <span className="run-time">{elapsed}</span>
        <div className="spacer" />
        {idling.length > 0 && (
          <button className="btn stop pill" onClick={() => stopIdle(slot)}>
            <Square size={12} fill="currentColor" /> {t('idle.stop')}
          </button>
        )}
      </div>

      {idling.length === 0 ? (
        <div className="empty">
          <Gamepad2 size={34} className="muted" />
          <p>
            <strong>{t('idle.empty')}</strong>
          </p>
          <p className="muted">{t('idle.emptyHint')}</p>
          <button className="btn pill" onClick={onGoGames}>
            {t('idle.goGames')}
          </button>
        </div>
      ) : (
        <div className="ggrid">
          {list.map((g) => (
            <GameCard
              key={g.appId}
              game={g}
              idling
              footer={
                <span
                  className="gcard-remove"
                  title={t('games.removeFromQueue')}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (idling.length === 1) stopIdle(slot)
                    else setIdle(slot, idling.filter((x) => x !== g.appId))
                  }}
                >
                  <X size={14} />
                </span>
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}
