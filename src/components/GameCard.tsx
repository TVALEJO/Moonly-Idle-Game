import { Check, Clock } from 'lucide-react'
import { art, nextArt } from '../steamArt'
import type { Game } from '../types'

export function hours(min: number) {
  const h = min / 60
  return h >= 10 ? `${Math.round(h).toLocaleString()}h` : `${h.toFixed(1)}h`
}

/** Portrait capsule with playtime chip, title and selection state. */
export function GameCard({
  game,
  selected,
  idling,
  onClick,
  title,
  footer,
}: {
  game: Game
  selected?: boolean
  idling?: boolean
  onClick?: () => void
  title?: string
  footer?: React.ReactNode
}) {
  const sources = art.portrait(game.appId)
  return (
    <button className={`gcard ${selected ? 'sel' : ''} ${idling ? 'idle' : ''}`} onClick={onClick} title={title}>
      <img className="gcard-art" src={sources[0]} onError={nextArt(sources)} alt="" loading="lazy" draggable={false} />
      <div className="gcard-shade" />
      <span className="gcard-chip">
        <Clock size={12} strokeWidth={2.2} />
        {hours(game.playtimeMinutes)}
      </span>
      {idling ? <span className="gcard-live" /> : <span className={`gcard-check ${selected ? 'on' : ''}`}>{selected && <Check size={13} strokeWidth={3} />}</span>}
      <div className="gcard-name">{game.name}</div>
      {footer}
    </button>
  )
}
