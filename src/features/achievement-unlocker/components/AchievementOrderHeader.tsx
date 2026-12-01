import { useTranslation } from 'react-i18next'
import { TbX } from 'react-icons/tb'
import { Alert, Button, Typography } from '@heroui/react'

interface AchievementOrderHeaderProps {
  name: string
  isDisabled: boolean
  hasProtectedAchievements: boolean
  onClose: () => void
}

// Static/fixed header for the achievement-order overlay - mirrors AchievementManagerHeader.tsx's
// header/body split (bg-background, border-b, shrink-0, close-then-title on the left) so import
// stays reachable while the virtualized timeline scrolls beneath them. The
// delay-before-first-unlock wait lives at the top of the timeline itself (AchievementOrderList.tsx's
// StartRow), not here. Import timings is a card in the title row rather than a small toolbar button:
// users repeatedly couldn't find it as a button, and as a card it can say what it does. The
// protected-achievements alert mirrors AchievementManagerHeader.tsx's own, with unlocker-specific
// wording - see useAchievementOrder.ts's `hasProtectedAchievements` for why it disqualifies the
// whole game.
export const AchievementOrderHeader = ({
  name,
  isDisabled,
  hasProtectedAchievements,
  onClose,
}: AchievementOrderHeaderProps) => {
  const { t } = useTranslation()

  return (
    // `data-tauri-drag-region` throughout - this overlay is also a `Modal.Container size='cover'`
    // (see AchievementOrderOverlay.tsx), which paints over Titlebar just like
    // AchievementManagerHeader.tsx's does; see that file's doc comment for the full explanation.
    <div
      className='bg-background relative z-10 flex shrink-0 flex-col gap-3 border-b border-border px-6 py-3'
      data-tauri-drag-region
    >
      <div className='flex items-center justify-between gap-4' data-tauri-drag-region>
        <div className='flex min-w-0 items-center gap-2' data-tauri-drag-region>
          <Button isIconOnly variant='ghost' onPress={onClose}>
            <TbX fontSize={18} />
          </Button>
          <div className='flex min-w-0 flex-col' data-tauri-drag-region>
            <Typography className='max-w-100 truncate' data-tauri-drag-region type='h3'>
              {name}
            </Typography>
            <Typography color='muted' data-tauri-drag-region type='body-xs'>
              {t('common.gameCardMenu.customOrder')}
            </Typography>
          </div>
        </div>
      </div>

      {hasProtectedAchievements && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('dashboard.achievements.protectedAlert.title')}</Alert.Title>
            <Alert.Description>
              {t('dashboard.achievementUnlocker.order.protectedAlert.description')}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
    </div>
  )
}
