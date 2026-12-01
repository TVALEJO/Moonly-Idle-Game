import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TbRefresh, TbSettings } from 'react-icons/tb'
import { AlertDialog, Button } from '@heroui/react'
import { PageTitle, PageToolbar } from '@/shared/components/dashboard/PageToolbar'
import { formatDuration } from '@/shared/utils/formatDuration'

// Matches src-tauri/src/inventory/market.rs::remove_market_listings' fixed 1000ms delay between
// each listing cancellation - unlike listing/selling, this isn't a configurable sellDelay setting.
const REMOVE_LISTING_DELAY_SECONDS = 1

interface InventoryPageHeaderProps {
  itemCount: number
  selectedCount: number
  // This account's inventory-manager `sellDelay` setting (seconds between each listing request the
  // backend makes - src-tauri/src/inventory/market.rs::list_items) - used only to estimate how long
  // a bulk action will take in the confirm dialogs below, not to drive any actual delay here.
  sellDelaySeconds: number
  // Gates the action buttons/pagination row - `false` before the account's inventory has been
  // fetched at least once this page visit (still initializing, or the connect panel is showing).
  // The title/count row itself always renders (see InventoryManagerPage's own doc comment on why -
  // every other page's header mounts unconditionally too).
  hasLoaded: boolean
  // Whether the inventory itself has anything in it, regardless of search and filters.
  hasItems: boolean
  isFetching: boolean
  isListing: boolean
  isSellingAll: boolean
  isRemovingListings: boolean
  // `isListing || isSellingAll || isSellingDupes || isRemovingListings`, computed once by
  // InventoryManagerPage (also passed to InventoryItemGrid) rather than re-derived here, so both
  // consumers agree on what "busy" means.
  isBusy: boolean
  onRefresh: () => void
  onOpenSettings: () => void
  onListSelected: () => void
  onSellAll: () => void
  onRemoveListings: () => void
}

// This page's toolbar: title/count, bulk actions (list selected / list all / list dupes / remove listings), a
// refresh button, and the settings-gear shortcut - mirrors `main`'s PageHeader scope minus
// pagination (InventoryItemGrid is now virtualized - a single scrolling view, no per-page split),
// with HeroUI v3's `AlertDialog` replacing `main`'s `CustomModal`-based confirmations (same
// component Sidebar's sign-out confirm already established). "List dupes" is the one gamer-tier
// gate here - enforced only at this call site, no Rust-side check.
export const InventoryPageHeader = ({
  itemCount,
  selectedCount,
  sellDelaySeconds,
  hasLoaded,
  hasItems,
  isFetching,
  isListing,
  isSellingAll,
  isRemovingListings,
  isBusy,
  onRefresh,
  onOpenSettings,
  onListSelected,
  onSellAll,
  onRemoveListings,
}: InventoryPageHeaderProps) => {
  const { t } = useTranslation()

  const [openDialog, setOpenDialog] = useState<
    'listSelected' | 'sellAll' | 'removeListings' | null
  >(null)
  const closeDialog = () => setOpenDialog(null)

  return (
    <>
      <PageToolbar
        start={
          hasLoaded &&
          hasItems && (
            <PageTitle count={itemCount} title={t('dashboard.sidebar.nav.inventoryManager')} />
          )
        }
      >
        {hasLoaded && (
          <>
            <Button
              isDisabled={!hasLoaded || selectedCount === 0 || isBusy}
              isPending={isListing}
              variant='secondary'
              onPress={() => setOpenDialog('listSelected')}
            >
              {t('dashboard.inventoryManager.actions.listSelected', { count: selectedCount })}
            </Button>

            <Button
              isDisabled={!hasLoaded || itemCount === 0 || isBusy}
              isPending={isSellingAll}
              variant='secondary'
              onPress={() => setOpenDialog('sellAll')}
            >
              {t('dashboard.inventoryManager.actions.sellAll', { count: itemCount })}
            </Button>

            <Button
              isDisabled={!hasLoaded || itemCount === 0 || isBusy}
              isPending={isRemovingListings}
              variant='danger-soft'
              onPress={() => setOpenDialog('removeListings')}
            >
              {t('dashboard.inventoryManager.actions.removeListings')}
            </Button>

            <Button
              isIconOnly
              aria-label={t('common.actions.refresh')}
              isPending={isFetching}
              variant='secondary'
              onPress={onRefresh}
            >
              <TbRefresh fontSize={18} />
            </Button>
          </>
        )}

        <Button
          isIconOnly
          aria-label={t('common.actions.settings')}
          variant='secondary'
          onPress={onOpenSettings}
        >
          <TbSettings fontSize={18} />
        </Button>
      </PageToolbar>

      <AlertDialog
        isOpen={openDialog === 'listSelected'}
        onOpenChange={open => !open && closeDialog()}
      >
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>
                  {t('dashboard.inventoryManager.confirm.listSelected.title', {
                    count: selectedCount,
                  })}
                </AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>
                {t('dashboard.inventoryManager.confirm.listSelected.description', {
                  count: selectedCount,
                  time: formatDuration(selectedCount * sellDelaySeconds),
                })}
              </AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={closeDialog}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  onPress={() => {
                    onListSelected()
                    closeDialog()
                  }}
                >
                  {t('common.actions.submit')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>

      <AlertDialog isOpen={openDialog === 'sellAll'} onOpenChange={open => !open && closeDialog()}>
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>
                  {t('dashboard.inventoryManager.confirm.sellAll.title')}
                </AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>
                {t('dashboard.inventoryManager.confirm.sellAll.description', {
                  count: itemCount,
                  time: formatDuration(itemCount * sellDelaySeconds),
                })}
              </AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={closeDialog}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  onPress={() => {
                    onSellAll()
                    closeDialog()
                  }}
                >
                  {t('common.actions.submit')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>

      <AlertDialog
        isOpen={openDialog === 'removeListings'}
        onOpenChange={open => !open && closeDialog()}
      >
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>
                  {t('dashboard.inventoryManager.confirm.removeListings.title')}
                </AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>
                {t('dashboard.inventoryManager.confirm.removeListings.description', {
                  time: formatDuration(itemCount * REMOVE_LISTING_DELAY_SECONDS),
                })}
              </AlertDialog.Body>
              <AlertDialog.Footer>
                <Button variant='secondary' onPress={closeDialog}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  variant='danger-soft'
                  onPress={() => {
                    onRemoveListings()
                    closeDialog()
                  }}
                >
                  {t('dashboard.inventoryManager.actions.removeListings')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>
    </>
  )
}
