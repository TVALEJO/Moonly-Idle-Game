import { getVersion } from '@tauri-apps/api/app'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FaStar } from 'react-icons/fa6'
import { Button, Modal, Spinner } from '@heroui/react'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { useUpdateStore } from '@/shared/stores/updateStore'
import { openExternalLink, RELEASES_URL, REPO_URL } from '@/shared/utils/links'

// Portions derived from Steam Game Idler (c) zevnda, Elastic License 2.0 - modified for Moonly Idle.
//
// Mounted once at root (`_app.tsx`), toggled from anywhere via `updateStore.showChangelog`. Moonly
// Idle's changelog is the GitHub Release notes for the running version, fetched from GitHub's public
// API and shown as plain text; if that fails (offline, rate-limited, no release for a dev build) the
// footer button still opens the releases page.
const RELEASE_API_URL = 'https://api.github.com/repos/TVALEJO/Moonly-Idle-Game/releases/tags/v'

async function fetchReleaseNotes(version: string) {
  try {
    const res = await fetch(`${RELEASE_API_URL}${version}`, {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!res.ok) return ''
    const release = (await res.json()) as { body?: string | null }
    return release.body?.trim() ?? ''
  } catch (error) {
    console.error('Error in (fetchReleaseNotes):', error)
    return ''
  }
}

export const ChangelogModal = () => {
  const { t } = useTranslation()
  const showChangelog = useUpdateStore(state => state.showChangelog)
  const setShowChangelog = useUpdateStore(state => state.setShowChangelog)
  const [appVersion, setAppVersion] = useState<string | null>(null)
  // null while loading, '' when there are no notes to show
  const [notes, setNotes] = useState<string | null>(null)

  useEffect(() => {
    if (showChangelog && appVersion === null) {
      getVersion()
        .then(setAppVersion)
        .catch(() => setAppVersion('latest'))
    }
  }, [showChangelog, appVersion])

  useEffect(() => {
    if (!showChangelog || appVersion === null || notes !== null) return
    let isCancelled = false
    fetchReleaseNotes(appVersion).then(result => {
      if (!isCancelled) setNotes(result)
    })
    return () => {
      isCancelled = true
    }
  }, [showChangelog, appVersion, notes])

  return (
    <Modal isOpen={showChangelog} onOpenChange={open => setShowChangelog(open)}>
      <Modal.Backdrop>
        <ModalDragRegion />
        <Modal.Container size='lg'>
          <Modal.Dialog className='overflow-hidden p-0'>
            <Modal.Header className='p-4'>
              <Modal.Heading>{t('menu.changelog')}</Modal.Heading>
              <Modal.CloseTrigger />
            </Modal.Header>
            <Modal.Heading className='sr-only'>{t('menu.changelog')}</Modal.Heading>
            <Modal.Body className='max-h-125 min-h-50 overflow-y-auto px-4 pb-4'>
              {notes === null ? (
                <div className='flex min-h-50 items-center justify-center'>
                  <Spinner size='lg' />
                </div>
              ) : notes ? (
                <p className='whitespace-pre-wrap text-sm leading-relaxed text-foreground/90'>
                  {notes}
                </p>
              ) : (
                <div className='flex min-h-50 items-center justify-center'>
                  <Button variant='secondary' onPress={() => openExternalLink(RELEASES_URL)}>
                    {t('menu.changelog')}
                  </Button>
                </div>
              )}
            </Modal.Body>
            <Modal.Footer className='justify-between mt-0 p-4 border-t border-separator'>
              <Button
                size='sm'
                className='bg-amber-500 hover:bg-amber-500'
                onPress={() => openExternalLink(REPO_URL)}
              >
                <FaStar fontSize={16} />
                {t('changelog.star')}
              </Button>
              <Button
                size='sm'
                variant='secondary'
                onPress={() =>
                  openExternalLink(appVersion ? `${RELEASES_URL}/tag/v${appVersion}` : RELEASES_URL)
                }
              >
                {t('menu.changelog')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
