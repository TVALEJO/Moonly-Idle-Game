import { useEffect, useRef, useState } from 'react'
import { cn } from '@heroui/react'
import { Unbounded } from 'next/font/google'
import Image from 'next/image'
import { usePlatformStore } from '@/shared/stores/platformStore'
import { imageLoads } from '@/shared/utils/heroArt'

// Moonly Idle: wide, logo-free Steam library art loaded straight from Steam's public CDN (each app
// ID here has a 3840px `library_hero_2x` image). In the order they play, so neighbours differ in colour.
const steamHero = (appId: number) =>
  `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_hero_2x.jpg`

const HERO_ART = [
  1245620, // ELDEN RING
  1091500, // Cyberpunk 2077
  2358720, // Black Myth: Wukong
  1086940, // Baldur's Gate 3
  2215430, // Ghost of Tsushima
  1174180, // Red Dead Redemption 2
  1593500, // God of War
  2246340, // Monster Hunter Wilds
  1716740, // Starfield
].map(appId => ({ src: steamHero(appId), focusX: 60 }))
const SLIDE_MS = 6000

// Moonly Idle: brand + feature words, the same in every language.
const HERO_WORDS = ['MOONLY', 'IDLE', 'UNLOCK', 'CLAIM'] as const
const MAX_WORD_PX = 84
// Unbounded is a very wide face: its capitals average about 0.9em, this leaves a little spare.
const WORD_EM_PER_CHAR = 0.95

// Includes latin-ext and cyrillic, unlike the Titlebar's wordmark
const unbounded = Unbounded({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  variable: '--font-unbounded',
})

// The sign-in screen's right side: game art crossfading behind four words that light up in turn.
// Each image is only shown once it has fully loaded, and one that fails is left out, so with no
// network the words simply sit on the plain background. Loaded one at a time to keep HERO_ART's order.
export const SignInHero = () => {
  const forceReducedMotion = usePlatformStore(state => state.forceReducedMotion) === true
  const [heroes, setHeroes] = useState<typeof HERO_ART>([])
  const [activeHero, setActiveHero] = useState(0)
  const [litWord, setLitWord] = useState(0)
  const loadedCount = useRef(0)

  useEffect(() => {
    let isCancelled = false
    const loadInOrder = async () => {
      for (const art of HERO_ART) {
        const hasLoaded = await imageLoads(art.src)
        if (isCancelled) return
        if (hasLoaded) {
          loadedCount.current += 1
          setHeroes(previous => [...previous, art])
        }
      }
    }
    void loadInOrder()
    return () => {
      isCancelled = true
    }
  }, [])

  // One timer so the next word lights as the next image fades in. It runs even with no art, so the
  // words still cycle offline. The image index wraps at however many have loaded by that tick, so
  // one arriving later never changes which image is currently showing.
  useEffect(() => {
    if (forceReducedMotion) return
    const interval = setInterval(() => {
      setLitWord(previous => (previous + 1) % HERO_WORDS.length)
      setActiveHero(previous => (previous + 1) % Math.max(loadedCount.current, 1))
    }, SLIDE_MS)
    return () => clearInterval(interval)
  }, [forceReducedMotion])

  const words: readonly string[] = HERO_WORDS
  // Sized from the longest word so every locale fits on one line per word: some of these run twice
  // as long as English. `cqw` is the width of the `@container` wrapper below.
  const longestWord = Math.max(...words.map(word => word.length))
  const fontSize = `min(${MAX_WORD_PX}px, calc(100cqw / ${(longestWord * WORD_EM_PER_CHAR).toFixed(2)}))`

  return (
    <div className='relative min-w-0 flex-1 overflow-hidden'>
      {heroes.map((hero, index) => (
        <Image
          fill
          key={hero.src}
          alt=''
          className={cn(
            'object-cover transition-opacity duration-1000 ease-smooth',
            index === activeHero ? 'opacity-100' : 'opacity-0',
          )}
          loading='eager'
          src={hero.src}
          style={{ objectPosition: `${hero.focusX}% 50%` }}
        />
      ))}

      {/* Keeps the words and the window controls readable over bright art */}
      <div className='pointer-events-none absolute inset-0 bg-linear-to-t from-black/80 to-transparent to-60%' />
      <div className='pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-black/50 to-transparent' />

      <div className='@container absolute inset-x-14 bottom-16'>
        <div
          aria-hidden
          className={cn(
            unbounded.className,
            'flex flex-col select-none font-extrabold uppercase leading-[0.92] tracking-[-0.02em] whitespace-nowrap',
          )}
          style={{ fontSize }}
        >
          {words.map((word, index) => (
            <span
              key={HERO_WORDS[index]}
              className={cn(
                'signin-word',
                index === litWord && 'signin-word--lit',
                forceReducedMotion && 'force-reduced-motion',
              )}
            >
              {word}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
