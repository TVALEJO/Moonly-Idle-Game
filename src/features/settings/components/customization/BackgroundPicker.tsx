import type { BackgroundStyle } from '@/shared/theme/appearance'
import { useTranslation } from 'react-i18next'
import { TbAlertTriangle, TbCircleCheck, TbPhoto, TbPhotoPlus, TbTrash } from 'react-icons/tb'
import { useBackgroundEditor } from '../../hooks/useBackgroundEditor'
import { customizationErrorMessageKey } from '../../utils/errorMessageKey'
import { CustomizationSection } from './CustomizationSection'
import { Alert, Button, Label, Slider, Spinner, Typography } from '@heroui/react'
import { BackgroundLayer } from '@/shared/components/background/BackgroundLayer'
import { MAX_BACKGROUND_BLUR, MAX_BACKGROUND_DIM } from '@/shared/stores/customBackgroundStore'

interface StyleSliderProps {
  label: string
  value: number
  max: number
  unit: string
  isDisabled: boolean
  onChange: (value: number) => void
  onChangeEnd: (value: number) => void
}

const StyleSlider = ({
  label,
  value,
  max,
  unit,
  isDisabled,
  onChange,
  onChangeEnd,
}: StyleSliderProps) => (
  <Slider.Root
    className='flex w-full flex-col gap-1.5'
    isDisabled={isDisabled}
    maxValue={max}
    minValue={0}
    step={1}
    value={value}
    onChange={next => onChange(Number(next))}
    onChangeEnd={next => onChangeEnd(Number(next))}
  >
    <div className='flex items-center justify-between'>
      <Label className='text-xs font-medium'>{label}</Label>
      <Slider.Output className='text-xs text-muted tabular-nums'>{`${value}${unit}`}</Slider.Output>
    </div>
    <Slider.Track>
      <Slider.Fill />
      <Slider.Thumb />
    </Slider.Track>
  </Slider.Root>
)

// Custom background: pick an image, see it behind a sample of the app with its dimming and blur,
// and get told whether text stays readable on it before it's applied.
export const BackgroundPicker = () => {
  const { t } = useTranslation()
  const editor = useBackgroundEditor(
    t('dashboard.settings.customization.background.dialogTitle'),
    t('dashboard.settings.customization.background.fileFilter'),
  )
  const { shownUrl, style, isBusy } = editor

  const updateStyle = (patch: Partial<BackgroundStyle>) => editor.setStyle({ ...style, ...patch })
  const commitStyle = (patch: Partial<BackgroundStyle>) =>
    void editor.commitStyle({ ...style, ...patch })

  const contrastLabel =
    editor.contrast === null || !Number.isFinite(editor.contrast)
      ? ''
      : t('dashboard.settings.customization.background.contrastRatio', {
          ratio: editor.contrast.toFixed(1),
        })

  return (
    <CustomizationSection
      description={t('dashboard.settings.customization.background.description')}
      title={t('dashboard.settings.customization.background.label')}
    >
      {shownUrl ? (
        <div className='flex flex-col gap-4 lg:flex-row'>
          {/* Preview: the real background layer under a miniature of the app's surfaces and text */}
          <div className='relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-background lg:w-80 lg:shrink-0'>
            {/* The preview is about a third of the window's width, so a third of the blur looks the same */}
            <BackgroundLayer
              blur={style.blur / 3}
              className='absolute inset-0'
              dataUrl={shownUrl}
              dim={style.dim}
            />
            <div className='relative flex h-full flex-col justify-between p-3'>
              <div className='flex flex-col gap-0.5'>
                <span className='text-sm font-semibold text-foreground'>
                  {t('dashboard.settings.customization.background.previewTitle')}
                </span>
                <span className='text-xs text-foreground/80'>
                  {t('dashboard.settings.customization.background.previewText')}
                </span>
              </div>
              <div className='flex gap-2'>
                <div className='h-10 flex-1 rounded-lg bg-surface' />
                <div className='h-10 flex-1 rounded-lg bg-surface' />
                <div className='h-10 w-14 rounded-lg bg-accent' />
              </div>
            </div>
            {isBusy && (
              <div className='absolute inset-0 flex items-center justify-center bg-background/60'>
                <Spinner size='sm' />
              </div>
            )}
          </div>

          <div className='flex min-w-0 flex-1 flex-col gap-3'>
            <StyleSlider
              isDisabled={isBusy}
              label={t('dashboard.settings.customization.background.dim')}
              max={MAX_BACKGROUND_DIM}
              unit='%'
              value={style.dim}
              onChange={dim => updateStyle({ dim })}
              onChangeEnd={dim => commitStyle({ dim })}
            />
            <StyleSlider
              isDisabled={isBusy}
              label={t('dashboard.settings.customization.background.blur')}
              max={MAX_BACKGROUND_BLUR}
              unit=' px'
              value={style.blur}
              onChange={blur => updateStyle({ blur })}
              onChangeEnd={blur => commitStyle({ blur })}
            />

            {editor.contrast !== null && (
              <div className='flex flex-wrap items-center gap-2'>
                {editor.isReadable ? (
                  <Typography className='flex items-center gap-1.5 text-success' type='body-xs'>
                    <TbCircleCheck aria-hidden={true} size={15} />
                    {t('dashboard.settings.customization.background.readable')} {contrastLabel}
                  </Typography>
                ) : (
                  <>
                    <Typography className='flex items-center gap-1.5 text-warning' type='body-xs'>
                      <TbAlertTriangle aria-hidden={true} size={15} />
                      {t('dashboard.settings.customization.background.hardToRead')} {contrastLabel}
                    </Typography>
                    <Button size='sm' variant='secondary' onPress={editor.makeReadable}>
                      {t('dashboard.settings.customization.background.makeReadable')}
                    </Button>
                  </>
                )}
              </div>
            )}

            <div className='mt-auto flex flex-wrap gap-2'>
              {editor.isDraft ? (
                <>
                  <Button isDisabled={isBusy} size='sm' variant='primary' onPress={editor.apply}>
                    {t('dashboard.settings.customization.background.apply')}
                  </Button>
                  <Button isDisabled={isBusy} size='sm' variant='secondary' onPress={editor.cancel}>
                    {t('common.actions.cancel')}
                  </Button>
                </>
              ) : (
                <>
                  <Button isDisabled={isBusy} size='sm' variant='secondary' onPress={editor.pick}>
                    <TbPhoto aria-hidden={true} size={16} />
                    {t('dashboard.settings.customization.background.change')}
                  </Button>
                  <Button
                    isDisabled={isBusy}
                    size='sm'
                    variant='danger-soft'
                    onPress={editor.remove}
                  >
                    <TbTrash aria-hidden={true} size={16} />
                    {t('dashboard.settings.customization.background.remove')}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className='flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-8 text-center'>
          <TbPhotoPlus aria-hidden={true} className='text-muted' size={28} />
          <Typography color='muted' type='body-xs'>
            {t('dashboard.settings.customization.background.empty')}
          </Typography>
          <Button isDisabled={isBusy} size='sm' variant='secondary' onPress={editor.pick}>
            {isBusy ? <Spinner size='sm' /> : <TbPhotoPlus aria-hidden={true} size={16} />}
            {t('dashboard.settings.customization.background.choose')}
          </Button>
        </div>
      )}

      {editor.errorCode && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {t(customizationErrorMessageKey(editor.errorCode), { code: editor.errorCode })}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
    </CustomizationSection>
  )
}
