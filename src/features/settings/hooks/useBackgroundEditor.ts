import type { BackgroundStyle } from '@/shared/theme/appearance'
import { open } from '@tauri-apps/plugin-dialog'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useCustomBackgroundStore } from '@/shared/stores/customBackgroundStore'
import { applyBackground, removeBackground, saveBackgroundStyle } from '@/shared/theme/appearance'
import {
  minimumReadableDim,
  READABLE_CONTRAST,
  sampleImage,
  textContrast,
  themeCanvasColor,
} from '@/shared/theme/backgroundContrast'
import { invoke } from '@/shared/utils/invoke'

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif']

interface Draft {
  path: string
  dataUrl: string
}

type Pixels = Awaited<ReturnType<typeof sampleImage>>

// State behind the Personalization tab's background editor. A newly picked image is only a draft
// - previewed, with its dimming already set to the least that keeps text readable - until the
// user applies it. Without a draft, the sliders edit the saved background directly (saved when a
// slider is released). Actions return nothing; failures land in `errorCode` for the UI to show.
export function useBackgroundEditor(dialogTitle: string, filterName: string) {
  const savedUrl = useCustomBackgroundStore(state => state.dataUrl)
  const savedDim = useCustomBackgroundStore(state => state.dim)
  const savedBlur = useCustomBackgroundStore(state => state.blur)

  const [draft, setDraft] = useState<Draft | null>(null)
  const [style, setStyle] = useState<BackgroundStyle>({ dim: savedDim, blur: savedBlur })
  const [pixels, setPixels] = useState<Pixels>([])
  const [isBusy, setIsBusy] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)

  const shownUrl = draft?.dataUrl ?? savedUrl

  // Follow the saved style while no draft is open (it loads asynchronously on start-up).
  useEffect(() => {
    if (!draft) setStyle({ dim: savedDim, blur: savedBlur })
  }, [draft, savedDim, savedBlur])

  // Sample whichever image is on show, for the readability check.
  useEffect(() => {
    if (!shownUrl) {
      setPixels([])
      return
    }
    let cancelled = false
    sampleImage(shownUrl)
      .then(sampled => !cancelled && setPixels(sampled))
      .catch(() => !cancelled && setPixels([]))
    return () => {
      cancelled = true
    }
  }, [shownUrl])

  const contrast = useMemo(
    () => (pixels.length > 0 ? textContrast(pixels, style.dim, themeCanvasColor()) : null),
    [pixels, style.dim],
  )

  const pick = useCallback(async () => {
    setErrorCode(null)
    const path = await open({
      title: dialogTitle,
      multiple: false,
      directory: false,
      filters: [{ name: filterName, extensions: IMAGE_EXTENSIONS }],
    })
    if (typeof path !== 'string') return
    setIsBusy(true)
    try {
      const dataUrl = await invoke<string>('preview_custom_background', { path })
      const sampled = await sampleImage(dataUrl)
      setPixels(sampled)
      setDraft({ path, dataUrl })
      setStyle(current => ({ ...current, dim: minimumReadableDim(sampled, themeCanvasColor()) }))
    } catch (error) {
      console.error('Error in (preview_custom_background):', error)
      setErrorCode(String(error))
    } finally {
      setIsBusy(false)
    }
  }, [dialogTitle, filterName])

  const apply = useCallback(async () => {
    if (!draft) return
    setIsBusy(true)
    setErrorCode(null)
    const error = await applyBackground(draft.path, style)
    setIsBusy(false)
    if (error) {
      setErrorCode(error)
    } else {
      setDraft(null)
    }
  }, [draft, style])

  const cancel = useCallback(() => {
    setDraft(null)
    setErrorCode(null)
  }, [])

  const remove = useCallback(async () => {
    setIsBusy(true)
    setErrorCode(null)
    const error = await removeBackground()
    setIsBusy(false)
    if (error) setErrorCode(error)
  }, [])

  // Saves the style of the already-applied background. A draft's style is saved with it on apply.
  const commitStyle = useCallback(
    async (next: BackgroundStyle) => {
      if (draft || !savedUrl) return
      const error = await saveBackgroundStyle(next)
      if (error) setErrorCode(error)
    },
    [draft, savedUrl],
  )

  const makeReadable = useCallback(() => {
    if (pixels.length === 0) return
    const next = { ...style, dim: minimumReadableDim(pixels, themeCanvasColor()) }
    setStyle(next)
    void commitStyle(next)
  }, [pixels, style, commitStyle])

  return {
    shownUrl,
    isDraft: draft !== null,
    style,
    setStyle,
    commitStyle,
    contrast,
    isReadable: contrast === null || contrast >= READABLE_CONTRAST,
    isBusy,
    errorCode,
    pick,
    apply,
    cancel,
    remove,
    makeReadable,
  }
}
