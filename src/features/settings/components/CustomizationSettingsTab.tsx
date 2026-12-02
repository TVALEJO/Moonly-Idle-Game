// Portions derived from Steam Game Idler (c) zevnda, Elastic License 2.0 - modified for Moonly Idle.
// Themes, fonts and the custom background are Moonly Idle's own (see src/shared/theme), available
// to everyone. They apply and save on their own through `appearance.ts`, independent of the
// settings modal's loaded `settings` object.
import type { Settings } from '../types'
import { useTranslation } from 'react-i18next'
import { customizationErrorMessageKey } from '../utils/errorMessageKey'
import { BackgroundPicker } from './customization/BackgroundPicker'
import { FontPicker } from './customization/FontPicker'
import { ThemePicker } from './customization/ThemePicker'
import { Alert, Button, ListBox, Select, Skeleton, toast } from '@heroui/react'
import { SettingsRow } from '@/shared/components/SettingsRow'
import { ToggleSwitch } from '@/shared/components/ToggleSwitch'
import { useDisableTooltipsStore } from '@/shared/stores/disableTooltipsStore'
import { useGameCardStyleStore } from '@/shared/stores/gameCardStyleStore'

interface CustomizationSettingsTabProps {
  settings: Settings | null
  isLoading: boolean
  loadErrorCode: string | null
  actionErrorCode: string | null
  onRefresh: () => void
  onSaveDisableTooltips: (enabled: boolean) => Promise<boolean>
}

export const CustomizationSettingsTab = ({
  settings,
  isLoading,
  loadErrorCode,
  actionErrorCode,
  onRefresh,
  onSaveDisableTooltips,
}: CustomizationSettingsTabProps) => {
  const { t } = useTranslation()
  const disableTooltips = useDisableTooltipsStore(state => state.disabled)
  const setDisableTooltips = useDisableTooltipsStore(state => state.setDisabled)
  const gameCardStyle = useGameCardStyleStore(state => state.style)
  const setGameCardStyle = useGameCardStyleStore(state => state.setStyle)

  const handleToggleTooltips = async (next: boolean) => {
    const ok = await onSaveDisableTooltips(next)
    if (ok) {
      setDisableTooltips(next)
    } else if (actionErrorCode) {
      toast.danger(t(customizationErrorMessageKey(actionErrorCode), { code: actionErrorCode }))
    }
  }

  if (loadErrorCode) {
    return (
      <div className='flex flex-col items-center gap-4 p-8 text-center'>
        <Alert className='max-w-md' status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('dashboard.settings.errors.title')}</Alert.Title>
            <Alert.Description>
              {t(customizationErrorMessageKey(loadErrorCode), { code: loadErrorCode })}
            </Alert.Description>
          </Alert.Content>
        </Alert>
        <Button variant='secondary' onPress={onRefresh}>
          {t('common.actions.tryAgain')}
        </Button>
      </div>
    )
  }

  if (isLoading || !settings) {
    return (
      <div className='flex flex-col gap-4'>
        <Skeleton className='h-40 w-full rounded-xl' />
        <Skeleton className='h-28 w-full rounded-xl' />
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className='h-10 w-full rounded-lg' />
        ))}
      </div>
    )
  }

  return (
    <div className='flex flex-col gap-4'>
      <ThemePicker />
      <BackgroundPicker />
      <FontPicker />

      <SettingsRow
        description={t('dashboard.settings.customization.tooltips.description')}
        title={t('dashboard.settings.customization.tooltips.label')}
      >
        <ToggleSwitch isSelected={disableTooltips} onChange={handleToggleTooltips} />
      </SettingsRow>

      {/* Saved per device rather than in settings.json - see gameCardStyleStore.ts */}
      <SettingsRow
        description={t('dashboard.settings.customization.gameCardStyle.description')}
        showDivider={true}
        title={t('dashboard.settings.customization.gameCardStyle.label')}
      >
        <Select.Root
          aria-label={t('dashboard.settings.customization.gameCardStyle.label')}
          className='w-48'
          selectedKey={gameCardStyle}
          onSelectionChange={key => setGameCardStyle(key === 'banner' ? 'banner' : 'cover')}
        >
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              <ListBox.Item
                id='cover'
                textValue={t('dashboard.settings.customization.gameCardStyle.cover')}
              >
                {t('dashboard.settings.customization.gameCardStyle.cover')}
                <ListBox.ItemIndicator />
              </ListBox.Item>
              <ListBox.Item
                id='banner'
                textValue={t('dashboard.settings.customization.gameCardStyle.banner')}
              >
                {t('dashboard.settings.customization.gameCardStyle.banner')}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            </ListBox>
          </Select.Popover>
        </Select.Root>
      </SettingsRow>
    </div>
  )
}
