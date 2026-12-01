import { ArrowDownUp, Play, RefreshCw, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useT } from '../i18n'
import { MAX_IDLE, refreshGames, setIdle } from '../store'
import type { Account } from '../types'
import { Featured } from './Featured'
import { GameCard } from './GameCard'

type Sort = 'hours' | 'name' | 'recent'

export function GamesView({ account, query }: { account: Account; query: string }) {
  const t = useT()
  const { slot, games, gamesLoading, idling } = account
  const [sort, setSort] = useState<Sort>('hours')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const online = account.conn === 'online'

  const featured = useMemo(
    () => [...(games ?? [])].sort((a, b) => b.playtimeMinutes - a.playtimeMinutes).slice(0, 8),
    [games],
  )

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    const out = (games ?? []).filter((g) => !q || g.name.toLowerCase().includes(q) || String(g.appId) === q)
    if (sort === 'hours') return [...out].sort((a, b) => b.playtimeMinutes - a.playtimeMinutes)
    if (sort === 'recent') return [...out].sort((a, b) => b.lastPlayed - a.lastPlayed)
    return out
  }, [games, query, sort])

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else if (next.size + idling.length < MAX_IDLE) next.add(id)
      return next
    })
  }

  const idlingSet = new Set(idling)

  return (
    <div className="page">
      {games && !query && <Featured account={account} games={featured} />}

      <div className="section-head">
        <h2>
          {t('games.all')} {games && <span className="count">{list.length.toLocaleString()}</span>}
        </h2>
        <div className="spacer" />
        <label className="select-pill">
          <ArrowDownUp size={15} />
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="hours">{t('games.sortHours')}</option>
            <option value="name">{t('games.sortName')}</option>
            <option value="recent">{t('games.sortRecent')}</option>
          </select>
        </label>
        <button
          className={`icon-round light ${gamesLoading ? 'spin' : ''}`}
          disabled={!online || gamesLoading}
          onClick={() => refreshGames(slot)}
          title={t('games.refresh')}
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {games == null ? (
        <div className="empty">
          {(online || gamesLoading) && <div className="spinner" />}
          <p className="muted">{online ? t('games.loadingLibrary') : t('games.connectFirst')}</p>
        </div>
      ) : list.length === 0 ? (
        <div className="empty">
          <p className="muted">{games.length === 0 ? t('games.none') : t('games.noMatch')}</p>
        </div>
      ) : (
        <div className="ggrid">
          {list.map((g) => {
            const isIdle = idlingSet.has(g.appId)
            return (
              <GameCard
                key={g.appId}
                game={g}
                idling={isIdle}
                selected={selected.has(g.appId)}
                title={isIdle ? t('games.alreadyIdle') : t('games.select')}
                onClick={() => !isIdle && toggle(g.appId)}
              />
            )
          })}
        </div>
      )}

      {selected.size > 0 && (
        <div className="selbar">
          <span>{t('games.selectionBar', { n: selected.size })}</span>
          <span className="muted small">
            {selected.size + idling.length}/{MAX_IDLE}
          </span>
          <button className="icon-round" onClick={() => setSelected(new Set())} title={t('games.clear')}>
            <X size={15} />
          </button>
          <button
            className="btn primary pill"
            disabled={!online}
            onClick={() => {
              setIdle(slot, [...new Set([...idling, ...selected])])
              setSelected(new Set())
            }}
          >
            <Play size={14} fill="currentColor" /> {t('games.start')}
          </button>
        </div>
      )}
    </div>
  )
}
