import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TbCheck } from 'react-icons/tb'
import { customizationErrorMessageKey } from '../../utils/errorMessageKey'
import { CustomizationSection } from './CustomizationSection'
import { cn, toast } from '@heroui/react'
import { useActiveThemeStore } from '@/shared/stores/activeThemeStore'
import { selectTheme } from '@/shared/theme/appearance'
import { THEME_OPTIONS } from '@/shared/theme/presets'

// Moonly's themes as cards painted with each theme's own canvas, card and accent colours, so the
// choice is visible before it's made. Picking one applies it to the whole app at once.
export const ThemePicker = () => {
  const { t } = useTranslation()
  const active = useActiveThemeStore(state => state.preset)
  const [pending, setPending] = useState<string | null>(null)

  const handleSelect = async (key: string) => {
    if (key === active || pending) return
    setPending(key)
    const errorCode = await selectTheme(key)
    setPending(null)
    if (errorCode) {
      toast.danger(t(customizationErrorMessageKey(errorCode), { code: errorCode }))
    }
  }

  return (
    <CustomizationSection
      description={t('dashboard.settings.customization.theme.description')}
      title={t('dashboard.settings.customization.theme.label')}
    >
      <div className='grid grid-cols-2 gap-3 sm:grid-cols-3' role='radiogroup'>
        {THEME_OPTIONS.map(({ key, labelKey, swatch }) => {
          const isActive = key === active
          return (
            <button
              key={key}
              aria-checked={isActive}
              className={cn(
                'group flex flex-col gap-2 rounded-xl border p-2 text-left transition-colors duration-150',
                'focus-visible:ring-2 focus-visible:ring-accent',
                isActive ? 'border-accent' : 'border-border hover:border-surface-tertiary',
              )}
              disabled={pending !== null}
              role='radio'
              type='button'
              onClick={() => handleSelect(key)}
            >
              <div
                className='relative flex h-16 items-end gap-1.5 overflow-hidden rounded-lg p-2'
                style={{ background: swatch.background }}
              >
                <div className='h-full w-1/4 rounded-md' style={{ background: swatch.surface }} />
                <div className='flex h-full flex-1 flex-col justify-end gap-1.5'>
                  <div className='h-2 w-3/4 rounded-full' style={{ background: swatch.surface }} />
                  <div className='h-3 w-1/2 rounded-full' style={{ background: swatch.accent }} />
                </div>
                {isActive && (
                  <span className='absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-accent-foreground'>
                    <TbCheck aria-hidden={true} size={13} />
                  </span>
                )}
              </div>
              <span className='px-0.5 text-sm font-medium'>{t(labelKey)}</span>
            </button>
          )
        })}
      </div>
    </CustomizationSection>
  )
}
