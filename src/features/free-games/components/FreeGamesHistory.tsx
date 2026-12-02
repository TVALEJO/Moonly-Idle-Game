import type { FreeGameHistoryEntry } from '../types'
import { useTranslation } from 'react-i18next'
import { TbAlertTriangle, TbCircleCheck, TbHistory } from 'react-icons/tb'
import { errorMessageKey } from '../utils/errorMessageKey'
import { Alert, Chip, EmptyState, Typography } from '@heroui/react'

interface FreeGamesHistoryProps {
  entries: FreeGameHistoryEntry[]
  errorCode: string | null
}

const HistoryRow = ({ entry }: { entry: FreeGameHistoryEntry }) => {
  const { t, i18n } = useTranslation()
  const isClaimed = entry.status === 'claimed'
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(entry.claimedAtMs)

  return (
    <li className='flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3'>
      {isClaimed ? (
        <TbCircleCheck className='shrink-0 text-success' fontSize={22} />
      ) : (
        <TbAlertTriangle className='shrink-0 text-danger' fontSize={22} />
      )}
      <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
        <Typography className='truncate' type='body-sm' weight='semibold'>
          {entry.name}
        </Typography>
        <Typography color='muted' type='body-xs'>
          {isClaimed
            ? date
            : [date, entry.reason && t(errorMessageKey(entry.reason), { code: entry.reason })]
                .filter(Boolean)
                .join(' · ')}
        </Typography>
      </div>
      <Chip color={entry.automatic ? 'accent' : 'default'} size='sm' variant='soft'>
        {entry.automatic
          ? t('dashboard.freeGames.history.automatic')
          : t('dashboard.freeGames.history.manual')}
      </Chip>
    </li>
  )
}

// Every claim this account made through Moonly, newest first: what, when, whether auto-redeem or
// a Claim click did it, and why a failed one failed. "Already owned" results aren't listed.
export const FreeGamesHistory = ({ entries, errorCode }: FreeGamesHistoryProps) => {
  const { t } = useTranslation()

  if (errorCode) {
    return (
      <div className='page-content flex flex-1 flex-col items-center justify-center'>
        <Alert className='max-w-md' status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('dashboard.freeGames.history.loadFailed')}</Alert.Title>
            <Alert.Description>
              {t(errorMessageKey(errorCode), { code: errorCode })}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      </div>
    )
  }

  if (entries.length === 0) {
    return (
      <EmptyState className='page-content flex flex-1 flex-col items-center justify-center gap-2 text-center'>
        <TbHistory fontSize={40} />
        <Typography type='h3'>{t('dashboard.freeGames.history.emptyTitle')}</Typography>
        <Typography color='muted' type='body-sm'>
          {t('dashboard.freeGames.history.emptyDescription')}
        </Typography>
      </EmptyState>
    )
  }

  const claimed = entries.filter(entry => entry.status === 'claimed')
  const automatic = claimed.filter(entry => entry.automatic).length

  return (
    <div className='page-content flex flex-col gap-3'>
      <Typography color='muted' type='body-sm'>
        {t('dashboard.freeGames.history.summary', { count: claimed.length, automatic })}
      </Typography>
      <ul className='flex flex-col gap-2'>
        {entries.map(entry => (
          <HistoryRow key={entry.appId} entry={entry} />
        ))}
      </ul>
    </div>
  )
}
