import type { ReactNode } from 'react'
import { Separator, Typography } from '@heroui/react'

interface CustomizationSectionProps {
  title: ReactNode
  description: ReactNode
  children: ReactNode
}

// A titled block whose control spans the full width underneath (theme grid, font list, background
// editor) - the stacked counterpart of `SettingsRow`, with the same type scale and divider.
export const CustomizationSection = ({
  title,
  description,
  children,
}: CustomizationSectionProps) => (
  <>
    <section className='flex flex-col gap-3'>
      <div className='flex flex-col gap-0.5'>
        <Typography type='body-sm' weight='semibold'>
          {title}
        </Typography>
        <Typography className='max-w-[70ch]' color='muted' type='body-xs'>
          {description}
        </Typography>
      </div>
      {children}
    </section>
    <Separator className='my-2 border-t border-border' />
  </>
)
