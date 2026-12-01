import { openUrl } from '@tauri-apps/plugin-opener'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { HELP_URL } from '../config'
import { LANGS, setLang, useLang, useT, type Lang } from '../i18n'
import { cancelLogin, discardAccount, loginCredentials, loginQr, submitCode, useStore } from '../store'
import type { Account } from '../types'
import { Brand } from './Brand'
import { HeroRotator } from './HeroRotator'

export function LoginView({ account }: { account: Account }) {
  const t = useT()
  const lang = useLang()
  const { login, slot, conn } = account
  const otherAccounts = useStore((s) => s.accounts.filter((a) => a.slot !== slot && a.accountName).length)
  const [username, setUsername] = useState(account.accountName ?? '')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const qrRequested = useRef(false)

  const ready = conn !== 'starting'
  const formVisible = login.stage === 'choose' || login.stage === 'qr'

  // Generate the QR as soon as the agent is ready, once per visit to this screen.
  useEffect(() => {
    if (ready && login.stage === 'choose' && !qrRequested.current) {
      qrRequested.current = true
      loginQr(slot)
    }
  }, [ready, login.stage, slot])

  function onCredentials(e: FormEvent) {
    e.preventDefault()
    if (!username.trim() || !password) return
    loginCredentials(slot, username.trim(), password)
    setPassword('')
  }

  function onCode(e: FormEvent) {
    e.preventDefault()
    if (!code.trim()) return
    submitCode(slot, code)
    setCode('')
  }

  function back() {
    if (account.accountName) cancelLogin(slot)
    else discardAccount(slot)
  }

  return (
    <div className="login-screen">
      <section className="login-side">
        <Brand />

        <div className="login-body">
          {otherAccounts > 0 && (
            <button className="icon-btn" onClick={back} title={t('login.back')} aria-label={t('login.back')}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
                <path d="M10 3 5 8l5 5M5 8h9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}

          {login.stage === 'code' ? (
            <form onSubmit={onCode} className="form">
              <h1>{t('guard.title')}</h1>
              <p className="muted">
                {login.codeKind === 'email'
                  ? t('guard.email', { email: login.email ?? t('guard.emailFallback') })
                  : t('guard.device')}
              </p>
              {login.retry && <div className="alert">{t('guard.wrong')}</div>}
              <input
                autoFocus
                className="code-input"
                value={code}
                maxLength={5}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="XXXXX"
              />
              <button className="btn light">{t('guard.verify')}</button>
              <button type="button" className="btn ghost pill" onClick={() => cancelLogin(slot)}>
                {t('login.cancel')}
              </button>
            </form>
          ) : login.stage === 'working' ? (
            <div className="login-wait">
              <div className="spinner" />
              <p className="muted">{t('login.connecting')}</p>
              <button className="btn ghost pill" onClick={() => cancelLogin(slot)}>
                {t('login.cancel')}
              </button>
            </div>
          ) : (
            formVisible && (
              <>
                <h1>{t('login.title')}</h1>

                {login.error && <div className="alert">{login.error}</div>}

                <form onSubmit={onCredentials} className="form">
                  <label htmlFor="if-user">
                    {t('login.username')}
                    <span className="req">*</span>
                  </label>
                  <input
                    id="if-user"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t('login.usernamePh')}
                    autoComplete="username"
                  />
                  <label htmlFor="if-pass">
                    {t('login.password')}
                    <span className="req">*</span>
                  </label>
                  <input
                    id="if-pass"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('login.passwordPh')}
                    autoComplete="current-password"
                  />
                  <button className="btn light" disabled={!ready || !username.trim() || !password}>
                    {ready ? t('login.submit') : t('login.preparing')}
                  </button>
                </form>

                <div className="divider" />

                <div className="qr-box">
                  <h2>{t('login.or')}</h2>
                  <div className="qr">
                    {login.qrUrl ? (
                      <QRCodeSVG value={login.qrUrl} size={150} bgColor="#ffffff" fgColor="#0b0d12" marginSize={2} />
                    ) : login.stage === 'qr' || !ready ? (
                      <div className="qr-wait">
                        <div className="spinner dark" />
                      </div>
                    ) : (
                      <button className="qr-wait" onClick={() => loginQr(slot)}>
                        {t('login.qrGenerate')}
                      </button>
                    )}
                  </div>
                  <p className="muted small">{t('login.qrHint')}</p>
                </div>
              </>
            )
          )}
        </div>

        <footer className="login-foot">
          <label className="lang-select">
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label="Idioma / Language">
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
              <path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </label>
          <button
            className="link"
            title={HELP_URL ? HELP_URL : t('login.helpSoon')}
            onClick={() => HELP_URL && openUrl(HELP_URL).catch(() => {})}
          >
            {t('login.help')}
          </button>
        </footer>
      </section>

      <HeroRotator />
    </div>
  )
}
