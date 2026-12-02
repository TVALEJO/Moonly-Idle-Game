import type { PersonaState } from '../../types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TbInfoCircle, TbX } from 'react-icons/tb'
import { Avatar, Button, Input, TextField, Typography } from '@heroui/react'
import { useAccountSummaryStore } from '@/shared/stores/accountSummaryStore'
import { useIdlingStore } from '@/shared/stores/idlingStore'
import { useSessionStore } from '@/shared/stores/sessionStore'

// Mirrors `MAX_CUSTOM_IDLE_STATUS_CHARS` in src-tauri/src/steam_agent/presence_settings.rs.
export const MAX_CUSTOM_IDLE_STATUS_CHARS = 64

// Statuses friends can't see you in-game with, so a custom status has nothing to show on.
const HIDDEN_STATES: ReadonlySet<PersonaState> = new Set(['Invisible', 'Offline'])

interface CustomIdleStatusFieldProps {
  saved: string | null
  personaState: PersonaState
  isDisabled: boolean
  onSave: (status: string | null) => Promise<boolean>
}

// The text friends see in place of "Playing <game>" while this account idles. Edited as a draft and
// saved with the button (or Enter), with a live preview of the friends-list line and a note when it
// can't show right now - not idling anything, or a status that hides you from friends.
export const CustomIdleStatusField = ({
  saved,
  personaState,
  isDisabled,
  onSave,
}: CustomIdleStatusFieldProps) => {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(saved ?? '')
  const accountKey = useSessionStore(state => state.activeAccountKey)
  const summary = useAccountSummaryStore(state => (accountKey ? state.summaries[accountKey] : null))
  const isIdling = useIdlingStore(state => state.appIds.length > 0)

  useEffect(() => setDraft(saved ?? ''), [saved])

  const trimmed = draft.trim()
  const isDirty = trimmed !== (saved ?? '')
  const isHidden = HIDDEN_STATES.has(personaState)

  const save = (value: string) => {
    if (isDisabled) return
    void onSave(value.trim() || null)
  }

  const hint = isHidden
    ? t('dashboard.settings.general.customIdleStatus.hiddenHint')
    : isIdling
      ? t('dashboard.settings.general.customIdleStatus.liveHint')
      : t('dashboard.settings.general.customIdleStatus.idleHint')

  return (
    <div className='flex flex-col gap-3'>
      <div className='flex flex-col gap-2 sm:flex-row sm:items-start'>
        <TextField
          aria-label={t('dashboard.settings.general.customIdleStatus.label')}
          className='w-full sm:max-w-sm'
          isDisabled={isDisabled}
          maxLength={MAX_CUSTOM_IDLE_STATUS_CHARS}
          value={draft}
          onChange={setDraft}
        >
          <div className='relative'>
            <Input
              autoComplete='off'
              className='pr-14'
              placeholder={t('dashboard.settings.general.customIdleStatus.placeholder')}
              onKeyDown={event => {
                if (event.key === 'Enter' && isDirty) save(draft)
              }}
            />
            <span className='pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted tabular-nums'>
              {`${draft.length}/${MAX_CUSTOM_IDLE_STATUS_CHARS}`}
            </span>
          </div>
        </TextField>
        <div className='flex gap-2'>
          <Button
            isDisabled={isDisabled || !isDirty}
            size='sm'
            variant='primary'
            onPress={() => save(draft)}
          >
            {t('common.actions.save')}
          </Button>
          {saved && (
            <Button
              aria-label={t('common.actions.clear')}
              isDisabled={isDisabled}
              size='sm'
              variant='secondary'
              onPress={() => save('')}
            >
              <TbX aria-hidden={true} size={16} />
              {t('common.actions.clear')}
            </Button>
          )}
        </div>
      </div>

      {/* Approximation of a friends-list entry: avatar, name and the in-game line in Steam's green */}
      <div className='flex max-w-sm items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5'>
        <Avatar className='size-9 shrink-0 rounded-md'>
          {summary?.avatarUrl && <Avatar.Image alt='' src={summary.avatarUrl} />}
          <Avatar.Fallback>{(summary?.personaName ?? '?').slice(0, 1)}</Avatar.Fallback>
        </Avatar>
        <div className='flex min-w-0 flex-col'>
          <span className='truncate text-sm font-semibold text-[#90ba3c]'>
            {summary?.personaName ?? t('dashboard.settings.general.customIdleStatus.previewName')}
          </span>
          <span className='truncate text-xs text-[#90ba3c]/85'>
            {trimmed || t('dashboard.settings.general.customIdleStatus.previewDefault')}
          </span>
        </div>
      </div>

      <Typography
        className={isHidden ? 'flex items-start gap-1.5 text-warning' : 'flex items-start gap-1.5'}
        color={isHidden ? undefined : 'muted'}
        type='body-xs'
      >
        <TbInfoCircle aria-hidden={true} className='mt-px shrink-0' size={14} />
        {hint}
      </Typography>
    </div>
  )
}
