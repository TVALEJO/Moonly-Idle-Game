import { useEffect, useState } from 'react'

/**
 * Right-hand showcase of the sign-in screen: Steam library art that cross-fades
 * every few seconds, with the four things Moonly Idle does lighting up in turn.
 * Art is loaded at runtime from Steam's public CDN (same source as the library grid).
 */
// All of these have 3840px "library_hero_2x" art (checked against the CDN).
const APP_IDS = [
  1245620, // ELDEN RING
  1091500, // Cyberpunk 2077
  2358720, // Black Myth: Wukong
  1086940, // Baldur's Gate 3
  2215430, // Ghost of Tsushima
  1174180, // Red Dead Redemption 2
  1593500, // God of War
  2246340, // Monster Hunter Wilds
  1716740, // Starfield
]

const WORDS = ['MOONLY', 'IDLE', 'UNLOCK', 'CLAIM']
const INTERVAL_MS = 6000

const base = (id: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}`
// Highest resolution first, then smaller fallbacks.
const SOURCES = ['library_hero_2x.jpg', 'library_hero.jpg', 'library_600x900_2x.jpg']

export function HeroRotator() {
  // Start on a random game so each launch feels different.
  const [index, setIndex] = useState(() => Math.floor(Math.random() * APP_IDS.length))
  const [broken, setBroken] = useState<Set<number>>(new Set())

  const usable = APP_IDS.filter((id) => !broken.has(id))

  useEffect(() => {
    const id = setInterval(() => setIndex((i) => i + 1), INTERVAL_MS)
    return () => clearInterval(id)
  }, [])

  if (usable.length === 0) return <div className="hero" />

  const current = usable[index % usable.length]
  const word = index % WORDS.length

  return (
    <div className="hero">
      {usable.map((id) => (
        <img
          key={id}
          className={`hero-img ${id === current ? 'on' : ''}`}
          src={`${base(id)}/${SOURCES[0]}`}
          alt=""
          decoding="async"
          draggable={false}
          onError={(e) => {
            const img = e.currentTarget
            const at = SOURCES.findIndex((s) => img.src.endsWith(s))
            if (at >= 0 && at < SOURCES.length - 1) img.src = `${base(id)}/${SOURCES[at + 1]}`
            else setBroken((b) => new Set(b).add(id))
          }}
        />
      ))}
      <div className="hero-shade" />
      <div className="hero-words" aria-hidden>
        {WORDS.map((w, i) => (
          <span key={w} className={i === word ? 'on' : ''}>
            {w}
          </span>
        ))}
      </div>
    </div>
  )
}
