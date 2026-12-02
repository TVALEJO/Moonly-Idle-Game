import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import {
  OWN_KEY_INTERVAL_MS,
  SHARED_KEY_INTERVAL_MS,
} from '@/features/games-list/hooks/useAutoUpdateGamesList'
import { SettingsRow } from '@/shared/components/SettingsRow'
import { ToggleSwitch } from '@/shared/components/ToggleSwitch'
import { useAutoUpdateGamesListStore } from '@/shared/stores/autoUpdateGamesListStore'
import { invoke } from '@/shared/utils/invoke'

// How often the "last checked" label re-renders, so "1 minute ago" keeps counting up.
const LABEL_REFRESH_MS = 30 * 1000

function relativeTime(timestamp: number, language: string) {
  const minutes = Math.round((timestamp - Date.now()) / 60000)
  return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(minutes, 'minute')
}

// "Automatically update games list" toggle, with a status line under it: how often the library is
// checked (more often with an own Steam Web API key) and when it was last checked. Saves on its
// own and flips `autoUpdateGamesListStore`, which starts or stops `useAutoUpdateGamesList` at once.
export const AutoUpdateGamesListRow = () => {
  const { t, i18n } = useTranslation()
  const enabled = useAutoUpdateGamesListStore(state => state.enabled)
  const hasCustomApiKey = useAutoUpdateGamesListStore(state => state.hasCustomApiKey)
  const lastCheckedAt = useAutoUpdateGamesListStore(state => state.lastCheckedAt)
  const [isSaving, setIsSaving] = useState(false)
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!enabled || lastCheckedAt === null) return
    const timer = window.setInterval(() => setTick(tick => tick + 1), LABEL_REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [enabled, lastCheckedAt])

  const handleToggle = async (next: boolean) => {
    setIsSaving(true)
    try {
      await invoke('set_auto_update_games_list', { enabled: next })
      useAutoUpdateGamesListStore.getState().setEnabled(next)
    } catch (error) {
      console.error('Error in (set_auto_update_games_list):', error)
      toast.danger(t('dashboard.settings.general.autoUpdateGamesList.saveFailed'))
    } finally {
      setIsSaving(false)
    }
  }

  const minutes = (hasCustomApiKey ? OWN_KEY_INTERVAL_MS : SHARED_KEY_INTERVAL_MS) / 60000
  const frequency = hasCustomApiKey
    ? t('dashboard.settings.general.autoUpdateGamesList.everyOwnKey', { count: minutes })
    : t('dashboard.settings.general.autoUpdateGamesList.every', { count: minutes })
  const checked =
    lastCheckedAt === null
      ? t('dashboard.settings.general.autoUpdateGamesList.notCheckedYet')
      : t('dashboard.settings.general.autoUpdateGamesList.lastChecked', {
          time: relativeTime(lastCheckedAt, i18n.language),
        })
  const status = enabled ? [frequency, checked].join(' · ') : null

  return (
    <SettingsRow
      description={
        <>
          {t('dashboard.settings.general.autoUpdateGamesList.description')}
          {status && <span className='mt-1 block text-accent'>{status}</span>}
        </>
      }
      title={t('dashboard.settings.general.autoUpdateGamesList.label')}
    >
      <ToggleSwitch isDisabled={isSaving} isSelected={enabled} onChange={handleToggle} />
    </SettingsRow>
  )
}
