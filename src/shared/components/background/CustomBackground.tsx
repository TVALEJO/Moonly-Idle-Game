import { BackgroundLayer } from './BackgroundLayer'
import { useCustomBackgroundStore } from '@/shared/stores/customBackgroundStore'

// The user's background picture, behind the whole dashboard. Mounted once in DashboardShell, under
// everything else (`-z-10` inside the body's stacking context, so it sits above the body's own
// canvas colour). Solid surfaces (sidebar, cards) keep painting over it; it shows wherever the
// content area is left unpainted.
export const CustomBackground = () => {
  const dataUrl = useCustomBackgroundStore(state => state.dataUrl)
  const dim = useCustomBackgroundStore(state => state.dim)
  const blur = useCustomBackgroundStore(state => state.blur)
  if (!dataUrl) return null
  return <BackgroundLayer blur={blur} className='fixed inset-0 -z-10' dataUrl={dataUrl} dim={dim} />
}
