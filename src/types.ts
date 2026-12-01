export type ConnState =
  | 'starting'
  | 'offline'
  | 'connecting'
  | 'connected'
  | 'loggingIn'
  | 'online'
  | 'reconnecting'

export type LoginStage = 'choose' | 'credentials' | 'qr' | 'code' | 'working'

export interface LoginState {
  stage: LoginStage
  qrUrl?: string
  codeKind?: 'device' | 'email'
  email?: string
  retry?: boolean
  error?: string
}

export interface Game {
  appId: number
  name: string
  playtimeMinutes: number
  iconHash: string
  lastPlayed: number
}

export interface LogEntry {
  t: number
  level: 'debug' | 'info' | 'warn' | 'error'
  message: string
}

export interface Account {
  slot: string
  accountName?: string
  personaName?: string
  steamId?: string
  conn: ConnState
  reconnectIn?: number
  login: LoginState
  games: Game[] | null
  gamesLoading: boolean
  idling: number[]
  idleStartedAt?: number
  logs: LogEntry[]
}

/** Every line the agent prints, see agent/SteamSession.cs */
export type AgentMessage =
  | { type: 'ready'; version: string }
  | { type: 'status'; state: ConnState | 'offline'; accountName?: string; inSeconds?: number }
  | { type: 'qr'; url: string }
  | { type: 'needCode'; kind: 'device' | 'email'; email?: string; retry: boolean }
  | { type: 'loginFailed'; message: string; needsLogin?: boolean }
  | { type: 'loggedIn'; accountName: string; steamId?: string }
  | { type: 'loggedOff'; reason: string }
  | { type: 'profile'; personaName: string; country?: string }
  | { type: 'games'; games: Game[] }
  | { type: 'idling'; appIds: number[]; startedAt?: number }
  | { type: 'savedAccounts'; accounts: string[] }
  | { type: 'log'; level: LogEntry['level']; message: string }
  | { type: 'error'; message: string }
  | { type: 'exited'; code: number | null }
