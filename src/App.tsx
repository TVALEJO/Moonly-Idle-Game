import { useState } from 'react'
import { GamesView } from './components/GamesView'
import { Header } from './components/Header'
import { IdleView } from './components/IdleView'
import { LogPanel } from './components/LogPanel'
import { LoginView } from './components/LoginView'
import { Sidebar, type Page } from './components/Sidebar'
import { Titlebar } from './components/Titlebar'
import { useStore } from './store'

export default function App() {
  const account = useStore((s) => s.accounts.find((a) => a.slot === s.activeSlot))
  const [page, setPage] = useState<Page>('games')
  const [query, setQuery] = useState('')

  // Login screen: brand-new account, a Steam Guard / QR step in progress, or a saved session that failed.
  const showLogin =
    !!account &&
    account.conn !== 'online' &&
    (!account.accountName ||
      account.login.stage === 'qr' ||
      account.login.stage === 'code' ||
      (account.conn === 'offline' && !!account.login.error))

  if (!account || showLogin) {
    return (
      <div className="shell">
        <Titlebar />
        {account && <LoginView account={account} />}
      </div>
    )
  }

  return (
    <div className="dash">
      <Header
        query={query}
        onQuery={(q) => {
          setQuery(q)
          if (q && page !== 'games') setPage('games')
        }}
      />
      <Sidebar page={page} onPage={setPage} account={account} />
      <main className="content">
        {page === 'games' && <GamesView account={account} query={query} />}
        {page === 'idling' && <IdleView account={account} onGoGames={() => setPage('games')} />}
        {page === 'log' && <LogPanel account={account} />}
      </main>
    </div>
  )
}
