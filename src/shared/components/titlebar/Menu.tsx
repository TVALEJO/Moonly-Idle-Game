import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  TbBookFilled,
  TbBugFilled,
  TbBulbFilled,
  TbDownload,
  TbListCheck,
  TbSquareRoundedChevronDown,
} from 'react-icons/tb'
import { Dropdown, toast } from '@heroui/react'
import { AppTooltip } from '@/shared/components/AppTooltip'
import { useUpdateStore } from '@/shared/stores/updateStore'
import { logFrontendWarn } from '@/shared/utils/frontendLogging'
import { DOCS_URL, NEW_ISSUE_URL, openExternalLink } from '@/shared/utils/links'
import {
  canAutoUpdateCheck,
  checkForUpdate,
  fetchLatest,
  performUpdate,
} from '@/shared/utils/update'

type MenuAction = 'guide' | 'report' | 'feature' | 'changelog' | 'checkUpdate'

// Titlebar overflow menu - guide/report/feature links (Moonly Idle repo), a changelog toggle, and an
// opt-in "check for updates" entry (hidden on builds that can't self-update - a portable Windows
// zip, or a Linux deb/rpm install; see platform::can_auto_update's doc comment). Uses HeroUI v3's
// Dropdown (react-aria Menu underneath) rather than main's older Dropdown/DropdownItem API.
export const Menu = () => {
  const { t } = useTranslation()
  const setShowChangelog = useUpdateStore(state => state.setShowChangelog)
  const [canAutoUpdate, setCanAutoUpdate] = useState(false)
  const [isChecking, setIsChecking] = useState(false)

  useEffect(() => {
    canAutoUpdateCheck().then(setCanAutoUpdate)
  }, [])

  const handleCheckForUpdates = async () => {
    try {
      setIsChecking(true)
      const update = await checkForUpdate()
      if (!update) {
        toast.info(t('toast.checkUpdate.none'))
        return
      }
      const latest = await fetchLatest()
      // Never throws - a failed install shows UpdateLoader's error state instead
      await performUpdate(update, { major: !!latest?.major })
    } catch (error) {
      toast.danger(t('toast.checkUpdate.error'))
      console.error('Error in (handleCheckForUpdates):', error)
      logFrontendWarn('Menu', 'manual update check failed', { error: String(error) })
    } finally {
      setIsChecking(false)
    }
  }

  const handleAction = (key: MenuAction) => {
    switch (key) {
      case 'guide':
        openExternalLink(DOCS_URL)
        break
      case 'report':
        openExternalLink(`${NEW_ISSUE_URL}?labels=bug`)
        break
      case 'feature':
        openExternalLink(`${NEW_ISSUE_URL}?labels=enhancement`)
        break
      case 'changelog':
        setShowChangelog(true)
        break
      case 'checkUpdate':
        void handleCheckForUpdates()
        break
    }
  }

  return (
    <Dropdown.Root>
      <AppTooltip.Root delay={300}>
        <AppTooltip.Trigger>
          <Dropdown.Trigger
            aria-label={t('common.menu')}
            className='flex h-14 w-12 items-center justify-center text-foreground outline-none transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-focus'
            isDisabled={isChecking}
          >
            <TbSquareRoundedChevronDown fontSize={18} />
          </Dropdown.Trigger>
        </AppTooltip.Trigger>
        <AppTooltip.Content placement='bottom'>{t('common.menu')}</AppTooltip.Content>
      </AppTooltip.Root>

      <Dropdown.Popover placement='bottom end'>
        <Dropdown.Menu
          aria-label={t('common.menu')}
          onAction={key => handleAction(key as MenuAction)}
        >
          <Dropdown.Item id='guide' textValue={t('menu.guide')}>
            <TbBookFilled fontSize={16} />
            {t('menu.guide')}
          </Dropdown.Item>
          <Dropdown.Item id='report' textValue={t('menu.issue')}>
            <TbBugFilled fontSize={16} />
            {t('menu.issue')}
          </Dropdown.Item>
          <Dropdown.Item id='feature' textValue={t('menu.feature')}>
            <TbBulbFilled fontSize={16} />
            {t('menu.feature')}
          </Dropdown.Item>
          <Dropdown.Item id='changelog' textValue={t('menu.changelog')}>
            <TbListCheck fontSize={16} />
            {t('menu.changelog')}
          </Dropdown.Item>
          {canAutoUpdate && (
            <Dropdown.Item id='checkUpdate' textValue={t('menu.update')}>
              <TbDownload fontSize={16} />
              {t('menu.update')}
            </Dropdown.Item>
          )}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  )
}
