import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useSyncExternalStore } from 'react'
import type { Account, AgentMessage, LogEntry } from './types'

export const MAX_IDLE = 32
const MAX_LOGS = 500
const SLOTS_KEY = 'moonly.slots'
const IDLE_KEY = 'moonly.idle.' // + accountName

interface State {
  accounts: Account[]
  activeSlot?: string
}

let state: State = { accounts: [] }
const listeners = new Set<() => void>()

function setState(next: State) {
  state = next
  listeners.forEach((l) => l())
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => select(state),
  )
}

function update(slot: string, fn: (a: Account) => Account) {
  setState({ ...state, accounts: state.accounts.map((a) => (a.slot === slot ? fn(a) : a)) })
}

function find(slot: string) {
  return state.accounts.find((a) => a.slot === slot)
}

function pushLog(slot: string, level: LogEntry['level'], message: string) {
  update(slot, (a) => ({ ...a, logs: [...a.logs.slice(-(MAX_LOGS - 1)), { t: Date.now(), level, message }] }))
}

// ---------- persistence (localStorage, guarded) ----------

interface SavedSlot {
  slot: string
  accountName?: string
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable: not fatal */
  }
}

function saveSlots() {
  writeJson(
    SLOTS_KEY,
    state.accounts.filter((a) => a.accountName).map<SavedSlot>((a) => ({ slot: a.slot, accountName: a.accountName })),
  )
}

// ---------- agent bridge ----------

function send(slot: string, message: Record<string, unknown>) {
  invoke('agent_send', { slot, message }).catch((e) => pushLog(slot, 'error', String(e)))
}

function newAccount(slot: string, accountName?: string): Account {
  return {
    slot,
    accountName,
    conn: 'starting',
    login: { stage: accountName ? 'working' : 'choose' },
    games: null,
    gamesLoading: false,
    idling: [],
    logs: [],
  }
}

async function startAgent(slot: string) {
  try {
    await invoke('agent_start', { slot })
  } catch (e) {
    update(slot, (a) => ({ ...a, conn: 'offline', login: { stage: 'choose', error: String(e) } }))
  }
}

function onMessage(slot: string, msg: AgentMessage) {
  const acc = find(slot)
  if (!acc) return

  switch (msg.type) {
    case 'ready':
      pushLog(slot, 'debug', `Agente listo (v${msg.version})`)
      if (acc.accountName) {
        update(slot, (a) => ({ ...a, conn: 'connecting', login: { stage: 'working' } }))
        send(slot, { cmd: 'loginSaved', accountName: acc.accountName })
      } else {
        update(slot, (a) => ({ ...a, conn: 'offline' }))
      }
      break

    case 'status':
      update(slot, (a) => {
        const conn = msg.state
        const offline = conn === 'offline'
        return {
          ...a,
          conn,
          reconnectIn: msg.inSeconds,
          login:
            offline && a.conn !== 'online' && a.login.stage !== 'choose'
              ? { stage: 'choose', error: a.login.error }
              : a.login,
        }
      })
      break

    case 'qr':
      // Ignore a late QR if the user already moved on (credentials, Steam Guard code…).
      update(slot, (a) =>
        a.login.stage === 'qr' || a.login.stage === 'choose' ? { ...a, login: { stage: 'qr', qrUrl: msg.url } } : a,
      )
      break

    case 'needCode':
      update(slot, (a) => ({
        ...a,
        login: { stage: 'code', codeKind: msg.kind, email: msg.email, retry: msg.retry },
      }))
      break

    case 'loginFailed':
      pushLog(slot, 'error', `Inicio de sesión fallido: ${msg.message}`)
      update(slot, (a) => ({ ...a, conn: 'offline', login: { stage: 'choose', error: msg.message } }))
      break

    case 'loggedIn': {
      update(slot, (a) => ({
        ...a,
        conn: 'online',
        accountName: msg.accountName,
        steamId: msg.steamId,
        login: { stage: 'choose' },
      }))
      saveSlots()
      pushLog(slot, 'info', `Sesión iniciada como ${msg.accountName}`)
      update(slot, (a) => ({ ...a, gamesLoading: true }))
      send(slot, { cmd: 'getGames' })
      // Resume whatever was idling last time this account was used.
      const current = find(slot)
      const saved = readJson<number[]>(IDLE_KEY + msg.accountName, [])
      if (current && current.idling.length === 0 && saved.length > 0) {
        send(slot, { cmd: 'idle', appIds: saved })
        pushLog(slot, 'info', `Reanudando idle de ${saved.length} juego(s) de la última sesión`)
      }
      break
    }

    case 'loggedOff':
      pushLog(slot, 'warn', `Sesión cerrada por Steam: ${msg.reason}`)
      break

    case 'profile':
      update(slot, (a) => ({ ...a, personaName: msg.personaName }))
      break

    case 'games':
      update(slot, (a) => ({ ...a, games: msg.games, gamesLoading: false }))
      pushLog(slot, 'info', `Biblioteca cargada: ${msg.games.length} juegos`)
      break

    case 'idling':
      update(slot, (a) => ({ ...a, idling: msg.appIds, idleStartedAt: msg.startedAt }))
      if (acc.accountName) writeJson(IDLE_KEY + acc.accountName, msg.appIds)
      pushLog(slot, 'info', msg.appIds.length ? `Idle activo en ${msg.appIds.length} juego(s)` : 'Idle detenido')
      break

    case 'savedAccounts':
      break

    case 'log':
      pushLog(slot, msg.level, msg.message)
      break

    case 'error':
      update(slot, (a) => ({ ...a, gamesLoading: false }))
      pushLog(slot, 'error', msg.message)
      break

    case 'exited':
      update(slot, (a) => ({ ...a, conn: 'offline', idling: [] }))
      pushLog(slot, 'warn', `El agente terminó (código ${msg.code ?? '?'})`)
      break
  }
}

let initialized = false

export async function init() {
  if (initialized) return
  initialized = true

  try {
    await listen<{ slot: string; payload: AgentMessage }>('agent', (e) => onMessage(e.payload.slot, e.payload.payload))
  } catch (e) {
    // Outside Tauri (plain browser preview) there is no event bridge; the UI still renders.
    console.warn('Moonly Idle: sin puente de Tauri', e)
  }

  // A reloaded window would otherwise leave the previous agents running.
  await invoke('agent_reset').catch(() => {})

  const saved = readJson<SavedSlot[]>(SLOTS_KEY, [])
  if (saved.length === 0) {
    addAccount()
    return
  }
  setState({ accounts: saved.map((s) => newAccount(s.slot, s.accountName)), activeSlot: saved[0].slot })
  saved.forEach((s) => startAgent(s.slot))
}

// ---------- actions ----------

export function addAccount() {
  const slot = crypto.randomUUID()
  setState({ accounts: [...state.accounts, newAccount(slot)], activeSlot: slot })
  startAgent(slot)
}

export function selectAccount(slot: string) {
  setState({ ...state, activeSlot: slot })
}

export function loginCredentials(slot: string, username: string, password: string) {
  update(slot, (a) => ({ ...a, login: { stage: 'working' } }))
  send(slot, { cmd: 'loginCredentials', username, password })
}

/** Starts a QR session; the form stays usable while the QR is shown. */
export function loginQr(slot: string) {
  update(slot, (a) => ({ ...a, login: { stage: 'qr', error: a.login.error } }))
  send(slot, { cmd: 'loginQr' })
}

/** Drops an account that never signed in (e.g. "Añadir cuenta" then back). */
export function discardAccount(slot: string) {
  invoke('agent_stop', { slot }).catch(() => {})
  const accounts = state.accounts.filter((a) => a.slot !== slot)
  setState({ accounts, activeSlot: accounts[0]?.slot })
  if (accounts.length === 0) addAccount()
}

export function submitCode(slot: string, code: string) {
  update(slot, (a) => ({ ...a, login: { ...a.login, stage: 'working' } }))
  send(slot, { cmd: 'submitCode', code })
}

export function cancelLogin(slot: string) {
  send(slot, { cmd: 'cancelLogin' })
  update(slot, (a) => ({ ...a, login: { stage: 'choose' } }))
}

export function reconnect(slot: string) {
  const acc = find(slot)
  if (!acc?.accountName) return
  update(slot, (a) => ({ ...a, conn: 'connecting', login: { stage: 'working' } }))
  send(slot, { cmd: 'loginSaved', accountName: acc.accountName })
}

export function refreshGames(slot: string) {
  update(slot, (a) => ({ ...a, gamesLoading: true }))
  send(slot, { cmd: 'getGames' })
}

export function setIdle(slot: string, appIds: number[]) {
  send(slot, { cmd: 'idle', appIds: appIds.slice(0, MAX_IDLE) })
}

export function stopIdle(slot: string) {
  send(slot, { cmd: 'stopIdle' })
}

/** Signs out. `forget` also deletes the saved session and removes the account from the app. */
export function logout(slot: string, forget: boolean) {
  const acc = find(slot)
  send(slot, { cmd: 'logout', forget })
  if (acc?.accountName) writeJson(IDLE_KEY + acc.accountName, [])
  if (forget) {
    invoke('agent_stop', { slot }).catch(() => {})
    const accounts = state.accounts.filter((a) => a.slot !== slot)
    setState({ accounts, activeSlot: accounts[0]?.slot })
    saveSlots()
    if (accounts.length === 0) addAccount()
  } else {
    update(slot, (a) => ({ ...a, conn: 'offline', idling: [], idleStartedAt: undefined }))
  }
}

/** Dev-only: `?demo` in a plain browser fills the dashboard with sample data for UI work. */
export function seedDemo() {
  const sample: [number, string, number][] = [
    [1245620, 'ELDEN RING', 9120], [1091500, 'Cyberpunk 2077', 6400], [2358720, 'Black Myth: Wukong', 3900],
    [1086940, "Baldur's Gate 3", 12400], [2215430, 'Ghost of Tsushima', 2100], [1174180, 'Red Dead Redemption 2', 15800],
    [1593500, 'God of War', 3300], [2246340, 'Monster Hunter Wilds', 5200], [1716740, 'Starfield', 1500],
    [730, 'Counter-Strike 2', 61200], [570, 'Dota 2', 30500], [271590, 'Grand Theft Auto V', 18800],
    [292030, 'The Witcher 3: Wild Hunt', 8800], [1145360, 'Hades', 4100], [413150, 'Stardew Valley', 7300],
    [105600, 'Terraria', 5600],
  ]
  const games = sample.map(([appId, name, playtimeMinutes], i) => ({ appId, name, playtimeMinutes, iconHash: '', lastPlayed: 1700000000 + i }))
  const acc: Account = {
    ...newAccount('demo', 'demo_user'),
    personaName: 'Idler',
    conn: 'online',
    login: { stage: 'choose' },
    games,
    idling: [1245620, 1091500],
    idleStartedAt: Date.now() - 754000,
  }
  setState({ accounts: [acc], activeSlot: 'demo' })
}
