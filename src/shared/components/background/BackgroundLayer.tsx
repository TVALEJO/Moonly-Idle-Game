import { cn } from '@heroui/react'

interface BackgroundLayerProps {
  dataUrl: string
  // % of the theme canvas colour laid over the image (0-90).
  dim: number
  // Blur radius in px (0-20).
  blur: number
  className?: string
}

// The picture plus its dimming layer. Shared by the dashboard backdrop (`CustomBackground`) and
// the settings preview, so what the preview shows is exactly what the app renders. The image is
// scaled up slightly while blurred so the blur's soft edge never shows at the borders.
export const BackgroundLayer = ({ dataUrl, dim, blur, className }: BackgroundLayerProps) => (
  <div aria-hidden={true} className={cn('pointer-events-none overflow-hidden', className)}>
    <div
      className='absolute inset-0 bg-cover bg-center transition-[filter] duration-200'
      style={{
        backgroundImage: `url("${dataUrl}")`,
        filter: blur > 0 ? `blur(${blur}px)` : undefined,
        transform: blur > 0 ? 'scale(1.06)' : undefined,
      }}
    />
    <div
      className='absolute inset-0 bg-background transition-opacity duration-200'
      style={{ opacity: dim / 100 }}
    />
  </div>
)
