import type { SteamCookiesLike } from '@/shared/stores/steamCookiesStore'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  TbBrandSteam,
  TbChevronDown,
  TbCircleCheckFilled,
  TbExternalLink,
  TbLogout,
  TbSettings,
} from 'react-icons/tb'
import { EMPTY_MANUAL_COOKIES_FORM_VALUE, ManualCookiesForm } from './ManualCookiesForm'
import { Alert, Button, cn, toast, Typography } from '@heroui/react'
import { PageBanner, PageBannerArea } from '@/shared/components/dashboard/PageBanner'
import { useSavedSteamCookies } from '@/shared/hooks/useSavedSteamCookies'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { DOCS_URL, openExternalLink } from '@/shared/utils/links'
import { showErrorToast } from '@/shared/utils/showErrorToast'
import { steamWebSessionErrorKey } from '@/shared/utils/steamWebSessionErrorKey'

// Single source of truth for the Steam Credentials docs link - shared by every surface that shows
// a "Learn more" button pointing at it (SteamCredentialsTab's own embedded title row, and this
// component's standalone-variant title row via `showLearnMoreLink`) so the URL only lives in one
// place.
export const STEAM_CREDENTIALS_DOCS_URL = DOCS_URL

// Where the manual-entry tab's "get your cookies from" note links to - the cookies themselves are
// only readable from a Steam Community page's own cookie jar, so this just points at the site
// itself rather than any particular sub-page.
const STEAM_COMMUNITY_URL = 'https://steamcommunity.com/'
// Shown as the link text instead of the full URL: the link can't wrap, so the full
// `https://.../` pushed the whole link onto its own line at the default window width.
const STEAM_COMMUNITY_LABEL = 'steamcommunity.com'

interface SteamCookiesConnectPanelProps<T extends SteamCookiesLike> {
  // Only rendered in the default 'standalone' variant (AuthCard's heading) - 'embedded' skips
  // both, since that caller (SteamCredentialsTab) already renders its own heading row above this
  // component, including its own "Learn more" docs link (see `showLearnMoreLink`'s doc comment
  // for why that tab renders its own instead of reusing this component's title row).
  title?: string
  // The standalone variant's banner illustration, a preview of the feature this unlocks
  art?: ReactNode
  // The standalone variant's settings button, since its page hides the toolbar while it shows
  onOpenSettings?: () => void
  // 'standalone' (default): centered, max-width card with its own title/description - a full
  // pre-dashboard-style connect prompt (CardFarmingStartPanel/InventoryConnectPanel). 'embedded':
  // no AuthCard/centering wrapper, just the description/tabs/form/error/buttons at the host's own width -
  // for mounting inside an already-chrome'd container (SteamCredentialsTab, inside the Settings
  // modal's tab panel).
  variant?: 'standalone' | 'embedded'
  savedCredentialsNote: string
  isSubmitting: boolean
  errorSlot?: ReactNode
  // Shows a "Clear" button (next to Submit) once a saved cookie set exists, wired to this
  // component's own `useSavedSteamCookies().clear()` - the single shared implementation for all
  // three surfaces (previously SteamCredentialsTab hand-rolled an identical copy). Off by default
  // since CardFarmingStartPanel/InventoryConnectPanel only opted in once Settings' Clear button
  // became the template for parity - see this component's own doc comment.
  showClear?: boolean
  // Adds a "Learn more" docs-link button next to the title, in the same spot/style as
  // SteamCredentialsTab's own embedded title row (see `variant`'s doc comment for why that tab
  // renders its own instead of using this prop). Only meaningful for the 'standalone' variant -
  // 'embedded' has no title row of its own here for it to attach to.
  showLearnMoreLink?: boolean
  // Toasts "Credentials saved"/"Credentials cleared" on a successful submit/clear - only
  // SteamCredentialsTab needs this: a Settings save/clear has no other visible feedback (the tab
  // just stays put), whereas CardFarmingStartPanel/InventoryConnectPanel's successful connect
  // already has its own feedback (the page transitions off the connect panel entirely), so a toast
  // on top would be redundant chrome.
  showSuccessToast?: boolean
  // Skips this component's own post-connect `save()` call for a successful manual submit - only
  // SteamCredentialsTab needs this: its `onConnect` (routed to `validate_and_save_steam_credentials`)
  // already persists Rust-side and updates the shared cookie store itself, so this component's own
  // `save()` afterward would just be a redundant second write of the identical values.
  skipAutoSave?: boolean
  // Validates whichever cookies were supplied against the caller's own feature-specific fetch
  // (`get_games_with_drops`/`get_inventory`, both routed through `session::resolve`'s Rust-side
  // validation) - deliberately does NOT start anything feature-specific beyond proving the cookies
  // work. `handleSubmit` only persists a manual cookie set (`save`) once this confirms it's real,
  // so an incorrect paste is never written to the credential store.
  onConnect: (manualCookies: T | undefined) => Promise<boolean>
}

// Shared shell for every "connect via Steam Community cookies" prompt - Card Farming's connect
// panel, Inventory Manager's connect panel, and the Settings modal's Steam Credentials tab (folded
// in 2026-07-18, see `variant`'s doc comment for how it adapts to that tab's embedded layout) - so
// connecting looks and behaves identically everywhere instead of three hand-synced near-duplicates.
//
// The main action is "Connect with Steam" (`connectAutomatically`): the user copies nothing.
// Its text says what will happen before anything does - an agent account reuses its Moonly
// sign-in; a local account gets Steam's own login page (password or QR) in a Moonly window - and
// that the session stays encrypted on this PC and renews itself. Pasting cookies by hand stays
// available, folded away as the advanced option. "Sign out and erase everything" removes the saved
// session and the sign-in window's profile in one click. Deliberately just a **connect** step - it
// never starts/fetches anything feature-specific itself; after connecting it calls the caller's
// `onConnect` (with no cookies for an automatic session, the backend resolves it).
//
// Also backed by `useSavedSteamCookies` so the manual form prefills from (and saves back to) the
// same OS-credential-store cookie set every surface shares - entering or clearing cookies on any
// one of these three screens makes that visible on the others too.
export function SteamCookiesConnectPanel<T extends SteamCookiesLike>({
  title,
  variant = 'standalone',
  savedCredentialsNote,
  isSubmitting,
  errorSlot,
  art,
  onOpenSettings,
  showClear = false,
  showLearnMoreLink = false,
  showSuccessToast = false,
  skipAutoSave = false,
  onConnect,
}: SteamCookiesConnectPanelProps<T>) {
  const { t } = useTranslation()
  const account = useSessionStore(state => state.account)
  const { savedCookies, isLoaded, save, clear, connectAutomatically } = useSavedSteamCookies<T>()
  const [cookiesForm, setCookiesForm] = useState(EMPTY_MANUAL_COOKIES_FORM_VALUE)
  const [prefilledFromSaved, setPrefilledFromSaved] = useState(false)
  const [isClearing, setIsClearing] = useState(false)
  const [isAutoConnecting, setIsAutoConnecting] = useState(false)
  const [autoErrorCode, setAutoErrorCode] = useState<string | null>(null)
  const [showManual, setShowManual] = useState(false)
  const isAgent = account?.mode === 'agent'
  const isAutoConnected = !!savedCookies?.automatic

  // Prefills once per load, not on every `savedCookies` identity change - same "sync once" pattern
  // as SteamCredentialsTab's own effect. Doesn't overwrite anything the user's already typed.
  //
  // Also clears back to empty if `savedCookies` disappears out from under an already-prefilled
  // form - a session-expiry detection (`session::ensure_valid`/mid-cycle scraper check) clears
  // the credential store (and this store's cached copy via `clearSavedSteamCookiesByKey`) while
  // this panel can still be mounted showing the now-dead value, so without this branch the fields
  // would keep silently displaying credentials the backend has already discarded. Guarded on
  // `prefilledFromSaved` rather than firing whenever `savedCookies` is falsy - that's also the
  // normal state for a first-time user who's mid-typing a brand-new set that never came from a
  // prefill, and blowing that away would be wrong.
  //
  // An automatic session never prefills anything: its values never reach the frontend at all.
  // A manually-saved set also unfolds the manual section, since that's where it lives.
  useEffect(() => {
    if (!isLoaded) return
    if (savedCookies && !savedCookies.automatic && !prefilledFromSaved) {
      setCookiesForm({ sls: savedCookies.sls, sma: savedCookies.sma ?? '' })
      setPrefilledFromSaved(true)
      setShowManual(true)
    } else if ((!savedCookies || savedCookies.automatic) && prefilledFromSaved) {
      setCookiesForm(EMPTY_MANUAL_COOKIES_FORM_VALUE)
      setPrefilledFromSaved(false)
    }
  }, [isLoaded, savedCookies, prefilledFromSaved])

  const canSubmit = cookiesForm.sls.trim() !== ''
  const submitLabel = t('common.actions.save')

  // Manual cookies are only ever persisted (`save`) once `onConnect` has actually proven they
  // authenticate, so a mistyped or stale paste never sits in the credential store.
  const handleSubmit = async () => {
    const manualCookies = {
      // The backend mints its own `sessionid` for every manually-supplied cookie set (see
      // `session::resolve`'s Rust-side doc comment) - this placeholder is never actually used.
      sid: '',
      sls: cookiesForm.sls.trim(),
      sma: cookiesForm.sma.trim() || undefined,
    } as T
    const ok = await onConnect(manualCookies)
    if (ok) {
      if (!skipAutoSave) save(manualCookies)
      if (showSuccessToast) toast.success(t('common.manualCookies.savedToast'))
    } else {
      // A failed submit means these exact values are confirmed not to work right now - never leave
      // them sitting in the form looking like they might still be fine. Force a genuine re-entry
      // rather than a "maybe just retry the same paste" state, matching this app's "notify, clear,
      // reenter" pattern for a dead/invalid credential elsewhere (steamCommunitySessionExpired.ts).
      // Unconditional on the specific error code - the effect above only catches a value that was
      // *previously* saved-and-valid going bad later; a fresh, never-saved attempt failing has no
      // `savedCookies` transition for that effect to react to at all, so this has to clear directly.
      setCookiesForm(EMPTY_MANUAL_COOKIES_FORM_VALUE)
      setPrefilledFromSaved(false)
    }
  }

  // "Connect with Steam". Errors show inline under the button (`autoErrorCode`), since the
  // host's own `errorSlot` belongs to its feature-specific connect.
  const handleAutoConnect = async () => {
    setAutoErrorCode(null)
    setIsAutoConnecting(true)
    const errorCode = await connectAutomatically()
    if (errorCode) {
      setIsAutoConnecting(false)
      setAutoErrorCode(errorCode)
      return
    }
    const ok = await onConnect(undefined)
    setIsAutoConnecting(false)
    if (ok && showSuccessToast) toast.success(t('common.steamWebSession.connectedToast'))
  }

  // "Sign out and erase everything" (`forget_steam_web_credentials`): removes the saved session -
  // automatic or pasted - and the Steam sign-in window's profile, then resets the form back to
  // empty. The one shared implementation every surface's button calls. A clear failure
  // (a credential-store IO error - rare) gets a generic toast rather than routing through the
  // caller's own feature-specific `errorSlot`/error-code mapping, since `clear_steam_credentials`
  // only ever throws one code (`steam_credentials_store_io_failed`) and every surface would show
  // the exact same text for it anyway. Unlike `handleSubmit`'s save-success toast, this one always
  // fires regardless of `showSuccessToast` - CardFarmingStartPanel/InventoryConnectPanel's connect
  // success has its own strong feedback (the page transitions off the connect panel entirely), but
  // a successful Clear only blanks the form fields, which alone doesn't distinguish "the stored
  // credential is actually gone" from "the fields just got reset for some other reason" on any
  // surface, not just Settings.
  const handleClear = async () => {
    setIsClearing(true)
    const errorCode = await clear()
    setIsClearing(false)
    if (errorCode) {
      showErrorToast(
        t('common.manualCookies.clearFailed', { code: errorCode }),
        errorCode,
        t('common.learnMore'),
      )
      return
    }
    setCookiesForm(EMPTY_MANUAL_COOKIES_FORM_VALUE)
    setPrefilledFromSaved(false)
    setAutoErrorCode(null)
    toast.success(t('common.manualCookies.clearedToast'))
  }

  const isStandalone = variant !== 'embedded'

  // Where pasted cookies come from - only shown inside the manual section, the one place it's
  // relevant.
  const cookiesSourceNote = (
    <Typography color='muted' type='body-xs'>
      {t('common.manualCookies.getCookiesNote')}{' '}
      <button
        type='button'
        className='inline-flex cursor-pointer items-center gap-1 text-accent hover:text-accent/80 duration-150'
        onClick={() => openExternalLink(STEAM_COMMUNITY_URL)}
      >
        {STEAM_COMMUNITY_LABEL}
        <TbExternalLink fontSize={12} />
      </button>
    </Typography>
  )

  const buttonSize = isStandalone ? 'md' : 'sm'
  // The banner's white call to action, like every other banner's main button
  const primaryButtonClassName = isStandalone ? 'bg-white text-black hover:bg-white/85' : undefined
  const settingsButton = isStandalone && onOpenSettings && (
    <Button variant='secondary' onPress={onOpenSettings}>
      <TbSettings fontSize={18} />
      {t('common.actions.settings')}
    </Button>
  )
  const isBusy = isSubmitting || isAutoConnecting || isClearing

  // The main path: says exactly what will happen before the user agrees to it by pressing.
  const automaticSection = (
    <div className='flex flex-col gap-3 rounded-xl border border-border bg-surface/60 p-4'>
      <div className='flex items-start gap-3'>
        <TbBrandSteam className='mt-0.5 shrink-0 text-foreground' fontSize={22} />
        <div className='flex flex-col gap-1'>
          <Typography type='body-sm' className='font-semibold'>
            {t('common.steamWebSession.title')}
          </Typography>
          <Typography color='muted' type='body-xs'>
            {t(
              isAgent
                ? 'common.steamWebSession.agentConsent'
                : 'common.steamWebSession.localConsent',
            )}
          </Typography>
        </div>
      </div>

      {isAutoConnected && (
        <div className='flex items-center gap-2 text-success'>
          <TbCircleCheckFilled fontSize={16} />
          <Typography type='body-xs' className='text-success'>
            {t('common.steamWebSession.connected')}
          </Typography>
        </div>
      )}

      {autoErrorCode && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {t(steamWebSessionErrorKey(autoErrorCode), { code: autoErrorCode })}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <div className='flex flex-wrap items-center gap-2'>
        <Button
          className={primaryButtonClassName}
          size={buttonSize}
          isDisabled={isSubmitting || isClearing}
          isPending={isAutoConnecting}
          onPress={handleAutoConnect}
        >
          <TbBrandSteam fontSize={18} />
          {t(
            isAutoConnected
              ? 'common.steamWebSession.reconnectButton'
              : 'common.steamWebSession.connectButton',
          )}
        </Button>
        {showClear && savedCookies && (
          <Button
            size={buttonSize}
            isDisabled={isSubmitting || isAutoConnecting}
            isPending={isClearing}
            variant='secondary'
            onPress={handleClear}
          >
            <TbLogout fontSize={16} />
            {t('common.steamWebSession.forgetButton')}
          </Button>
        )}
      </div>
    </div>
  )

  // The fallback: pasting cookies by hand, folded away unless a pasted set is already saved.
  const manualSection = (
    <div className='flex flex-col gap-3'>
      <button
        type='button'
        aria-expanded={showManual}
        className='inline-flex w-fit cursor-pointer items-center gap-1 text-sm text-muted hover:text-foreground duration-150'
        onClick={() => setShowManual(open => !open)}
      >
        <TbChevronDown
          className={cn('duration-150', showManual ? 'rotate-0' : '-rotate-90')}
          fontSize={16}
        />
        {t('common.steamWebSession.manualToggle')}
      </button>

      {showManual && (
        <div className='flex flex-col gap-3 pl-5'>
          {cookiesSourceNote}
          {prefilledFromSaved && (
            <Typography color='muted' type='body-xs'>
              {savedCredentialsNote}
            </Typography>
          )}
          <ManualCookiesForm isDisabled={isBusy} value={cookiesForm} onChange={setCookiesForm} />
          <div>
            <Button
              size={buttonSize}
              variant='secondary'
              isDisabled={!canSubmit || isClearing || isAutoConnecting}
              isPending={isSubmitting}
              onPress={handleSubmit}
            >
              {submitLabel}
            </Button>
          </div>
        </div>
      )}
    </div>
  )

  const content = (
    <div className='flex flex-col gap-4'>
      {/* The embedded host (SteamCredentialsTab) has no banner, so the intro goes here instead. */}
      {!isStandalone && (
        <Typography color='muted' type='body-sm'>
          {t('dashboard.settings.steamCredentials.description')}
        </Typography>
      )}

      {automaticSection}

      {/* Under the main action, where the user is already looking after pressing it. */}
      {errorSlot}

      {manualSection}

      {isStandalone && (settingsButton || showLearnMoreLink) && (
        <div className='flex flex-wrap items-center gap-2'>
          {settingsButton}
          {showLearnMoreLink && (
            <Button
              className='ml-auto inline-flex items-center gap-1'
              variant='ghost'
              onPress={() => openExternalLink(STEAM_CREDENTIALS_DOCS_URL)}
            >
              {t('common.learnMore')}
              <TbExternalLink fontSize={16} />
            </Button>
          )}
        </div>
      )}
    </div>
  )

  if (variant === 'embedded') {
    return content
  }

  // One banner holding the whole prompt, like the app's other "nothing here yet" pages: what's needed
  // and the form on the left, a preview of the feature it unlocks on the right. Card Farming and the
  // Inventory Manager both render this, so the two prompts look the same.
  return (
    <PageBannerArea>
      <PageBanner
        art={art}
        description={<p>{t('dashboard.settings.steamCredentials.description')}</p>}
        title={title ?? ''}
      >
        {content}
      </PageBanner>
    </PageBannerArea>
  )
}
