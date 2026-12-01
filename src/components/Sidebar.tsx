import { Award, Boxes, Gamepad2, Gift, Heart, Hourglass, Layers, Play, ScrollText, type LucideIcon } from 'lucide-react'
import { useT } from '../i18n'
import type { Account } from '../types'
import { AccountMenu } from './AccountMenu'

export type Page = 'games' | 'idling' | 'log'

interface NavItem {
  id: Page | 'soon'
  key: Parameters<ReturnType<typeof useT>>[0]
  icon: LucideIcon
}

const GROUPS: NavItem[][] = [
  [
    { id: 'games', key: 'nav.games', icon: Gamepad2 },
    { id: 'idling', key: 'nav.idling', icon: Play },
    { id: 'soon', key: 'nav.favorites', icon: Heart },
    { id: 'soon', key: 'nav.freeGames', icon: Gift },
  ],
  [
    { id: 'soon', key: 'nav.cards', icon: Layers },
    { id: 'soon', key: 'nav.achievements', icon: Award },
    { id: 'soon', key: 'nav.autoIdle', icon: Hourglass },
  ],
  [
    { id: 'soon', key: 'nav.inventory', icon: Boxes },
    { id: 'log', key: 'nav.log', icon: ScrollText },
  ],
]

export function Sidebar({ page, onPage, account }: { page: Page; onPage: (p: Page) => void; account: Account }) {
  const t = useT()

  return (
    <aside className="sidebar">
      <nav className="nav">
        {GROUPS.map((group, gi) => (
          <div className="nav-group" key={gi}>
            {group.map((item) => {
              const Icon = item.icon
              const soon = item.id === 'soon'
              const active = !soon && item.id === page
              const busy = item.id === 'idling' && account.idling.length > 0
              return (
                <button
                  key={item.key}
                  className={`nav-item ${active ? 'on' : ''} ${soon ? 'soon' : ''}`}
                  disabled={soon}
                  onClick={() => !soon && onPage(item.id as Page)}
                >
                  <Icon size={17} strokeWidth={1.8} />
                  <span>{t(item.key)}</span>
                  {busy && <span className="nav-dot" />}
                  {soon && <span className="nav-soon">{t('nav.soon')}</span>}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      <AccountMenu account={account} />
    </aside>
  )
}
