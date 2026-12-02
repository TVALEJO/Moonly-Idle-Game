import type { FontPreset } from '@/shared/theme/font'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { customizationErrorMessageKey } from '../../utils/errorMessageKey'
import { CustomizationSection } from './CustomizationSection'
import { ListBox, Select, toast, Typography } from '@heroui/react'
import { useActiveThemeStore } from '@/shared/stores/activeThemeStore'
import { selectFont } from '@/shared/theme/appearance'
import { FONT_LABEL_KEYS, FONT_STACKS, isFontPreset } from '@/shared/theme/font'

const FONT_KEYS = Object.keys(FONT_STACKS) as FontPreset[]

// The app-wide font. Every option is listed in its own typeface, and the sample line below shows
// the chosen one at body size - the whole app switches as soon as one is picked.
export const FontPicker = () => {
  const { t } = useTranslation()
  const active = useActiveThemeStore(state => state.font)
  const [isSaving, setIsSaving] = useState(false)

  const handleChange = async (key: string) => {
    if (!isFontPreset(key) || key === active) return
    setIsSaving(true)
    const errorCode = await selectFont(key as FontPreset)
    setIsSaving(false)
    if (errorCode) {
      toast.danger(t(customizationErrorMessageKey(errorCode), { code: errorCode }))
    }
  }

  return (
    <CustomizationSection
      description={t('dashboard.settings.customization.font.description')}
      title={t('dashboard.settings.customization.font.label')}
    >
      <div className='flex flex-col gap-3 sm:flex-row sm:items-center'>
        <Select.Root
          aria-label={t('dashboard.settings.customization.font.label')}
          className='w-full sm:w-56'
          isDisabled={isSaving}
          selectedKey={active}
          onSelectionChange={key => handleChange(String(key))}
        >
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {FONT_KEYS.map(key => (
                <ListBox.Item key={key} id={key} textValue={t(FONT_LABEL_KEYS[key])}>
                  <span style={{ fontFamily: FONT_STACKS[key] }}>{t(FONT_LABEL_KEYS[key])}</span>
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select.Root>
        <Typography className='min-w-0 truncate' color='muted' type='body-sm'>
          {t('dashboard.settings.customization.font.sample')}
        </Typography>
      </div>
    </CustomizationSection>
  )
}
