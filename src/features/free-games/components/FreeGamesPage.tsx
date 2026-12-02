import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TbRefresh, TbSettings } from 'react-icons/tb'
import { useClaimFreeGame } from '../hooks/useClaimFreeGame'
import { useFreeGames } from '../hooks/useFreeGames'
import { useFreeGamesHistory } from '../hooks/useFreeGamesHistory'
import { errorMessageKey } from '../utils/errorMessageKey'
import { FreeGamesEmptyBanner } from './FreeGamesEmptyBanner'
import { FreeGamesGrid } from './FreeGamesGrid'
import { FreeGamesHistory } from './FreeGamesHistory'
import {
  Alert,
  AlertDialog,
  Button,
  Tab,
  TabIndicator,
  TabList,
  TabListContainer,
  TabsRoot,
} from '@heroui/react'
import { useRouter } from 'next/router'
import { PageBannerArea } from '@/shared/components/dashboard/PageBanner'
import { PageBody } from '@/shared/components/dashboard/PageBody'
import { CountChip, PageToolbar } from '@/shared/components/dashboard/PageToolbar'
import { GameGridSkeleton } from '@/shared/components/GameGridSkeleton'
import { GameListTabPanel } from '@/shared/components/GameListTabPanel'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { useSettingsModalStore } from '@/shared/stores/settingsModalStore'
import { switchViewWithTransition } from '@/shared/utils/pageTransition'

type FreeGamesTab = 'available' | 'history'

// Claimable free games - discovery (get_free_games) is a public, mode-agnostic scrape with no
// account concept, already filtered here against this account's owned games (useFreeGames reuses
// games-list's useGamesList rather than a second ownership fetch, same reuse pattern idling
// established). Claiming genuinely differs per sign-in mode server-side (see
// src-tauri/src/free_games/mod.rs's doc comment) but the frontend never branches on that itself -
// one claim_free_game command handles it. The History tab lists this account's past claims.
export const FreeGamesPage = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const openSettings = useSettingsModalStore(state => state.open)
  const account = useSessionStore(state => state.account)
  const { freeGames, isLoading, isRefreshing, errorCode, refresh } = useFreeGames()
  const { pendingAppIds, outcomes, errorCodes, claim } = useClaimFreeGame()
  const history = useFreeGamesHistory()
  const [activeTab, setActiveTab] = useState<FreeGamesTab>('available')
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)

  useEffect(() => {
    if (!account) {
      router.replace('/')
    }
  }, [account, router])

  if (!account) {
    return null
  }

  // The empty banner carries its own refresh and settings buttons.
  const isEmpty = !isLoading && !errorCode && freeGames.length === 0

  return (
    <div className='flex h-full flex-col'>
      <PageBody>
        <TabsRoot
          className='tabs-transition-area flex min-h-0 flex-1 flex-col'
          selectedKey={activeTab}
          onSelectionChange={key =>
            switchViewWithTransition('tabs', () => setActiveTab(key as FreeGamesTab))
          }
        >
          <PageToolbar
            start={
              <TabListContainer className='shrink-0'>
                <TabList>
                  <Tab className='gap-2 whitespace-nowrap' id='available'>
                    {t('dashboard.freeGames.tabs.available')}
                    {!isLoading && <CountChip count={freeGames.length} />}
                    <TabIndicator />
                  </Tab>
                  <Tab className='gap-2 whitespace-nowrap' id='history'>
                    {t('dashboard.freeGames.tabs.history')}
                    {!history.isLoading && <CountChip count={history.entries.length} />}
                    <TabIndicator />
                  </Tab>
                </TabList>
              </TabListContainer>
            }
          >
            {activeTab === 'history' && history.entries.length > 0 && (
              <Button
                className='shrink-0'
                isPending={history.isClearing}
                variant='danger-soft'
                onPress={() => setConfirmClearOpen(true)}
              >
                {t('common.actions.clear')}
              </Button>
            )}
            {activeTab === 'available' && !isEmpty && (
              <>
                <Button
                  isIconOnly
                  aria-label={t('common.actions.refresh')}
                  isPending={isRefreshing}
                  variant='secondary'
                  onPress={refresh}
                >
                  <TbRefresh fontSize={18} />
                </Button>
                <Button
                  isIconOnly
                  aria-label={t('common.actions.settings')}
                  variant='secondary'
                  onPress={() => openSettings('freeGames')}
                >
                  <TbSettings fontSize={18} />
                </Button>
              </>
            )}
          </PageToolbar>

          <GameListTabPanel id='available'>
            {isLoading ? (
              <GameGridSkeleton />
            ) : errorCode ? (
              <div className='page-content flex flex-1 flex-col items-center justify-center gap-4'>
                <Alert className='max-w-md' status='danger'>
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>{t('dashboard.freeGames.errors.title')}</Alert.Title>
                    <Alert.Description>
                      {t(errorMessageKey(errorCode), { code: errorCode })}
                    </Alert.Description>
                  </Alert.Content>
                </Alert>
                <Button variant='secondary' onPress={refresh}>
                  {t('common.actions.tryAgain')}
                </Button>
              </div>
            ) : isEmpty ? (
              <PageBannerArea hasToolbar>
                <FreeGamesEmptyBanner isRefreshing={isRefreshing} onRefresh={refresh} />
              </PageBannerArea>
            ) : (
              <FreeGamesGrid
                errorCodes={errorCodes}
                games={freeGames}
                outcomes={outcomes}
                pendingAppIds={pendingAppIds}
                onClaim={claim}
              />
            )}
          </GameListTabPanel>

          <GameListTabPanel id='history'>
            {!history.isLoading && (
              <FreeGamesHistory entries={history.entries} errorCode={history.errorCode} />
            )}
          </GameListTabPanel>
        </TabsRoot>

        <AlertDialog isOpen={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
          <AlertDialog.Backdrop>
            <AlertDialog.Container>
              <AlertDialog.Dialog>
                <AlertDialog.Header>
                  <AlertDialog.Heading>
                    {t('dashboard.freeGames.history.confirmClearTitle')}
                  </AlertDialog.Heading>
                </AlertDialog.Header>
                <AlertDialog.Body>
                  {t('dashboard.freeGames.history.confirmClearDescription')}
                </AlertDialog.Body>
                <AlertDialog.Footer>
                  <Button variant='secondary' onPress={() => setConfirmClearOpen(false)}>
                    {t('common.actions.cancel')}
                  </Button>
                  <Button
                    variant='danger-soft'
                    onPress={() => {
                      history.clear()
                      setConfirmClearOpen(false)
                    }}
                  >
                    {t('common.actions.clear')}
                  </Button>
                </AlertDialog.Footer>
              </AlertDialog.Dialog>
            </AlertDialog.Container>
          </AlertDialog.Backdrop>
        </AlertDialog>
      </PageBody>
    </div>
  )
}
