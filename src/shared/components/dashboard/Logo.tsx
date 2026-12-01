// Portions derived from Steam Game Idler (c) zevnda, Elastic License 2.0 - modified for Moonly Idle.
import Image from 'next/image'

interface LogoProps {
  width?: number
  height?: number
  className?: string
}

// Moonly Idle's purple moon mark (`public/logo.png`, the same art as the app icon). `className` is
// merged onto the default so call sites can adjust size or opacity.
export const Logo = ({ width = 20, height = 20, className = '' }: LogoProps) => {
  return (
    <Image
      data-tauri-drag-region
      alt=''
      className={`pointer-events-none shrink-0 select-none ${className}`}
      draggable={false}
      height={height}
      src='/logo.png'
      width={width}
    />
  )
}
