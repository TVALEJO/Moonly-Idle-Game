import type { FreeGamesSettings } from '@/features/free-games/types'
import { useTranslation } from 'react-i18next'
import { freeGamesErrorMessageKey } from '../utils/errorMessageKey'
import { Alert, Button, toast } from '@heroui/react'
import { SettingsRow } from '@/shared/components/SettingsRow'
import { ToggleSwitch } from '@/shared/components/ToggleSwitch'
import { useFreeGameNotificationsStore } from '@/shared/stores/freeGameNotificationsStore'
import { useSessionStore } from '@/shared/stores/sessionStore'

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
// (`free_game_notifications`, see settings::Settings's doc comment) plus this account's auto-redeem
// toggle (`free_games::settings::FreeGamesSettings`), free for every account. The toggle is the same
// in both sign-in modes: a Steam Sign-in account needs nothing else, while turning it on for a
// local-mode account first signs in to the Steam Store once in a window (see useFreeGamesSettings'
// `establishSession`), and that account also gets a button to sign the store session out again.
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
  const isLocal = useSessionStore(state => state.account?.mode === 'local')
  const autoRedeem = settings?.autoRedeem ?? false
  const isBusy = isLoading || isEstablishingSession || isClearingSession || settings === null

  const handleToggleAutoRedeem = (next: boolean) =>
    next && isLocal ? onEstablishSession() : onToggleAutoRedeem(next)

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

      <SettingsRow
        description={
          <>
            {t('dashboard.settings.freeGames.autoRedeem.description')}
            {isLocal && (
              <span className='mt-1 block'>
                {t('dashboard.settings.freeGames.autoRedeem.localNote')}
              </span>
            )}
            {actionErrorCode && (
              <span className='mt-1 block text-danger'>
                {t(freeGamesErrorMessageKey(actionErrorCode), { code: actionErrorCode })}
              </span>
            )}
          </>
        }
        showDivider={false}
        title={t('dashboard.settings.freeGames.autoRedeem.label')}
      >
        <div className='flex shrink-0 items-center gap-3'>
          {isLocal && autoRedeem && (
            <Button
              isPending={isClearingSession}
              size='sm'
              variant='secondary'
              onPress={onClearSession}
            >
              {t('common.actions.signOut')}
            </Button>
          )}
          <ToggleSwitch
            isDisabled={isBusy}
            isSelected={autoRedeem}
            onChange={handleToggleAutoRedeem}
          />
        </div>
      </SettingsRow>
    </div>
  )
}
