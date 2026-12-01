import { useTranslation } from 'react-i18next'
import { FaGithub } from 'react-icons/fa6'
import { TbBookFilled } from 'react-icons/tb'
import { AppTooltip } from '@/shared/components/AppTooltip'
import { DOCS_URL, openExternalLink, REPO_URL } from '@/shared/utils/links'

// Moonly Idle: settings sidebar footer - docs (the repo README) and the GitHub repo.
export const SocialButtons = () => {
  const { t } = useTranslation()

  const links = [
    {
      href: DOCS_URL,
      icon: TbBookFilled,
      labelKey: 'menu.guide',
    },
    { href: REPO_URL, icon: FaGithub, labelKey: 'dashboard.settings.footer.github' },
  ] as const

  return (
    <div className='flex items-center justify-center gap-1'>
      {links.map(({ href, icon: Icon, labelKey }) => (
        <AppTooltip.Root delay={300} key={href}>
          <AppTooltip.Trigger>
            <button
              aria-label={t(labelKey)}
              className='rounded-full p-2 text-muted outline-none transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus cursor-pointer'
              type='button'
              onClick={() => openExternalLink(href)}
            >
              <Icon fontSize={18} />
            </button>
          </AppTooltip.Trigger>
          <AppTooltip.Content placement='top'>{t(labelKey)}</AppTooltip.Content>
        </AppTooltip.Root>
      ))}
    </div>
  )
}
