/** Steam CDN art for an app, best size first. Used with <img onError={nextArt(...)}>. */
const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps'

export const art = {
  portrait: (id: number) => [`${CDN}/${id}/library_600x900_2x.jpg`, `${CDN}/${id}/library_600x900.jpg`, `${CDN}/${id}/header.jpg`],
  hero: (id: number) => [`${CDN}/${id}/library_hero_2x.jpg`, `${CDN}/${id}/library_hero.jpg`, `${CDN}/${id}/header.jpg`],
  logo: (id: number) => [`${CDN}/${id}/logo_2x.png`, `${CDN}/${id}/logo.png`],
}

/** onError handler that walks down the list of sources, then hides the image. */
export function nextArt(sources: string[]) {
  return (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    const at = sources.indexOf(img.src)
    if (at >= 0 && at < sources.length - 1) img.src = sources[at + 1]
    else img.style.visibility = 'hidden'
  }
}
