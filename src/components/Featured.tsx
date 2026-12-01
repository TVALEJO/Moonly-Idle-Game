import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useT } from '../i18n'
import { art, nextArt } from '../steamArt'
import { MAX_IDLE, setIdle } from '../store'
import type { Account, Game } from '../types'

const ROTATE_MS = 8000

/** Banner carousel over the account's most-played games, with a one-click idle button. */
export function Featured({ account, games }: { account: Account; games: Game[] }) {
  const t = useT()
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused || games.length < 2) return
    const id = setInterval(() => setI((x) => (x + 1) % games.length), ROTATE_MS)
    return () => clearInterval(id)
  }, [paused, games.length])

  if (games.length === 0) return null
  const current = games[i % games.length]
  const idling = account.idling.includes(current.appId)
  const go = (d: number) => setI((x) => (x + d + games.length) % games.length)

  return (
    <section className="featured" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {games.map((g) => (
        <img
          key={g.appId}
          className={`featured-bg ${g.appId === current.appId ? 'on' : ''}`}
          src={art.hero(g.appId)[0]}
          onError={nextArt(art.hero(g.appId))}
          alt=""
          draggable={false}
        />
      ))}
      <div className="featured-shade" />

      <h2 className="featured-title">{t('games.featured')}</h2>

      <div className="featured-logo-wrap">
        <img
          key={current.appId}
          className="featured-logo"
          src={art.logo(current.appId)[0]}
          onError={nextArt(art.logo(current.appId))}
          alt={current.name}
          draggable={false}
        />
      </div>

      <div className="featured-actions">
        <button
          className="btn light pill"
          disabled={idling || account.conn !== 'online'}
          onClick={() => setIdle(account.slot, [...account.idling, current.appId].slice(0, MAX_IDLE))}
        >
          <Play size={15} fill="currentColor" /> {idling ? t('games.idlingThis') : t('games.idleThis')}
        </button>
      </div>

      {games.length > 1 && (
        <div className="featured-nav">
          <button className="icon-round glass" onClick={() => go(-1)} title={t('games.prev')}>
            <ChevronLeft size={17} />
          </button>
          <div className="featured-dots">
            {games.map((g, n) => (
              <span key={g.appId} className={n === i % games.length ? 'on' : ''} onClick={() => setI(n)} />
            ))}
          </div>
          <button className="icon-round glass" onClick={() => go(1)} title={t('games.next')}>
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </section>
  )
}
