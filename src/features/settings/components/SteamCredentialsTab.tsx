// Portions derived from Steam Game Idler (c) zevnda, Elastic License 2.0 - modified for Moonly Idle.
import type { SteamCookies } from '../types'
import { useTranslation } from 'react-i18next'
import { TbExternalLink } from 'react-icons/tb'
import { steamCredentialsErrorMessageKey } from '../utils/errorMessageKey'
import { Alert, Button, Skeleton } from '@heroui/react'
import {
  STEAM_CREDENTIALS_DOCS_URL,
  SteamCookiesConnectPanel,
} from '@/shared/components/SteamCookiesConnectPanel'
import { openExternalLink } from '@/shared/utils/links'

interface SteamCredentialsTabProps {
  isLoading: boolean
  isSaving: boolean
  loadErrorCode: string | null
  actionErrorCode: string | null
  onRefresh: () => void
  onSave: (next: SteamCookies) => Promise<boolean>
}

// Sits in this tab's title row, which SettingsPanel owns so it stays still while the tab's content
// animates in.
export const SteamCredentialsDocsLink = () => {
  const { t } = useTranslation()

  return (
    <Button
      size='sm'
      variant='secondary'
      className='inline-flex shrink-0 items-center gap-1 text-sm duration-150 cursor-pointer'
      type='button'
      onClick={() => openExternalLink(STEAM_CREDENTIALS_DOCS_URL)}
    >
      {t('common.learnMore')}
      <TbExternalLink fontSize={14} />
    </Button>
  )
}

// The Steam Credentials category of the (app-wide) SettingsModal - lets the user save Steam
// Community cookies (sls/sma) once by pasting them, so Card Farming and Inventory Manager don't
// need them re-entered every time (the same OS credential store backs all three surfaces via
// `useSavedSteamCookies`). Moonly Idle has no automatic cookie acquisition - that was a paid
// feature in Moonly Idle and is not included.
export const SteamCredentialsTab = ({
  isLoading,
  isSaving,
  loadErrorCode,
  actionErrorCode,
  onRefresh,
  onSave,
}: SteamCredentialsTabProps) => {
  const { t } = useTranslation()

  // `undefined` is never sent by the manual-only panel; treat it as a no-op for type safety.
  // No cookies means "Connect with Steam" already connected and saved the session on its own
  // (`connect_steam_community`), so there's nothing left to save here.
  const handleConnect = async (manualCookies: SteamCookies | undefined) =>
    manualCookies === undefined ? true : onSave(manualCookies)

  if (loadErrorCode) {
    return (
      <div className='flex flex-col items-center gap-4 p-8 text-center'>
        <Alert className='max-w-md' status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('dashboard.settings.errors.title')}</Alert.Title>
            <Alert.Description>
              {t(steamCredentialsErrorMessageKey(loadErrorCode), { code: loadErrorCode })}
            </Alert.Description>
          </Alert.Content>
        </Alert>
        <Button size='sm' variant='secondary' onPress={onRefresh}>
          {t('common.actions.tryAgain')}
        </Button>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className='flex flex-col gap-4'>
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className='h-10 w-full rounded-lg' />
        ))}
      </div>
    )
  }

  return (
    <div className='flex flex-col gap-5'>
      <SteamCookiesConnectPanel<SteamCookies>
        errorSlot={
          actionErrorCode ? (
            <Alert status='danger'>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description>
                  {t(steamCredentialsErrorMessageKey(actionErrorCode), { code: actionErrorCode })}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          ) : undefined
        }
        isSubmitting={isSaving}
        savedCredentialsNote={t('common.manualCookies.savedFromSettingsNote')}
        showClear
        showSuccessToast
        skipAutoSave
        variant='embedded'
        onConnect={handleConnect}
      />
    </div>
  )
}
