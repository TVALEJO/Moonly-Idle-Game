import type { FreeGamesSettings } from '@/features/free-games/types'
import { useTranslation } from 'react-i18next'
import { freeGamesErrorMessageKey } from '../utils/errorMessageKey'
import { Alert, Button, toast } from '@heroui/react'
import { SettingsRow } from '@/shared/components/SettingsRow'
import { ToggleSwitch } from '@/shared/components/ToggleSwitch'
import { useFreeGameNotificationsStore } from '@/shared/stores/freeGameNotificationsStore'

interface FreeGamesSettingsTabProps {
  onSaveFreeGameNotifications: (enabled: boolean) => Promise<boolean>
  notificationsActionErrorCode: string | null
  settings: FreeGamesSettings | null
  isLoading: boolean
  isEstablishingSession: boolean
  isClearingSession: boolean
  loadErrorCode: string | null
  actionErrorCode: string | null
  onRefresh: () => void
  onToggleAutoRedeem: (enabled: boolean) => Promise<boolean>
  onEstablishSession: () => Promise<boolean>
  onClearSession: () => Promise<boolean>
}

// The Free Games category of the (app-wide) SettingsModal - the app-wide notification toggle
// (`free_game_notifications`, see settings::Settings's doc comment) plus this account's
// gamer-tier-gated auto-redeem toggle (`free_games::settings::FreeGamesSettings`). Auto-redeem's
// controls genuinely differ per sign-in mode (see useFreeGamesSettings.ts's doc comments): agent
// mode is a plain switch (no store session needed at all to auto-redeem - see
// `free_games/mod.rs`'s doc comment), CLI mode instead uses sign-in/sign-out buttons that double as
// the on/off control, matching `main`'s own CLI-only automation flow but scoped to this account's
// own webview profile rather than `main`'s shared one.
export const FreeGamesSettingsTab = ({
  onSaveFreeGameNotifications,
  notificationsActionErrorCode,
  settings,
  isLoading,
  isEstablishingSession,
  isClearingSession,
  loadErrorCode,
  actionErrorCode,
  onRefresh,
  onToggleAutoRedeem,
  onEstablishSession,
  onClearSession,
}: FreeGamesSettingsTabProps) => {
  const { t } = useTranslation()
  // Live value, not `settings.freeGameNotifications` - `useFreeGamesWatcher` (mounted in
  // DashboardShell) already hydrates this store on app start regardless of whether this modal is
  // ever opened, same split GeneralSettingsTab's antiAway toggle uses.
  const notificationsEnabled = useFreeGameNotificationsStore(state => state.enabled)
  const setNotificationsEnabled = useFreeGameNotificationsStore(state => state.setEnabled)

  const handleToggleNotifications = async (next: boolean) => {
    const ok = await onSaveFreeGameNotifications(next)
    if (ok) {
      setNotificationsEnabled(next)
    } else if (notificationsActionErrorCode) {
      toast.danger(
        t(freeGamesErrorMessageKey(notificationsActionErrorCode), {
          code: notificationsActionErrorCode,
        }),
      )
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
              {t(freeGamesErrorMessageKey(loadErrorCode), { code: loadErrorCode })}
            </Alert.Description>
          </Alert.Content>
        </Alert>
        <Button variant='secondary' onPress={onRefresh}>
          {t('common.actions.tryAgain')}
        </Button>
      </div>
    )
  }

  return (
    <div className='flex flex-col gap-5'>
      <SettingsRow
        description={t('dashboard.settings.freeGames.notifications.description')}
        title={t('dashboard.settings.freeGames.notifications.label')}
      >
        <ToggleSwitch isSelected={notificationsEnabled} onChange={handleToggleNotifications} />
      </SettingsRow>
    </div>
  )
}
