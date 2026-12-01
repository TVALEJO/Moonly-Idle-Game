// Decides Moonly Idle's next release from the Conventional Commits since the current version's tag,
// for .github/workflows/release.yml. Run from the repo root.
//
//   node scripts/release-version.mjs           prints the decision
//   node scripts/release-version.mjs --write   also bumps package.json, tauri.conf.json, Cargo.toml
//                                              and Cargo.lock to the new version
//
// - The current version has no `v<version>` tag yet: release it as it is.
// - Otherwise, from each commit since that tag: a `!` after the type or a `BREAKING CHANGE:` footer
//   means major, `feat` minor, and `fix`, `perf`, `refactor` or `revert` patch. Anything else
//   (`docs`, `ci`, `chore`, `test`, `style`, `build`) changes nothing users get, so no release.
//
// In GitHub Actions the result also goes to $GITHUB_OUTPUT as `release` (true/false) and `version`.
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

const PACKAGE_JSON = 'package.json'
const TAURI_CONF = 'src-tauri/tauri.conf.json'
const CARGO_TOML = 'src-tauri/Cargo.toml'
const CARGO_LOCK = 'src-tauri/Cargo.lock'
const CRATE_NAME = 'moonly-idle'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

const BREAKING_HEADER = /^\w+(\([^)]*\))?!:/
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE:/m
const MINOR_HEADER = /^feat(\([^)]*\))?:/
const PATCH_HEADER = /^(fix|perf|refactor|revert)(\([^)]*\))?:/

function decideBump(messages) {
  let bump = null
  for (const message of messages) {
    const header = message.split('\n')[0]
    if (BREAKING_HEADER.test(header) || BREAKING_FOOTER.test(message)) return 'major'
    if (MINOR_HEADER.test(header)) bump = 'minor'
    else if (!bump && PATCH_HEADER.test(header)) bump = 'patch'
  }
  return bump
}

function nextVersion(version, bump) {
  const [major, minor, patch] = version.split('.').map(Number)
  if (bump === 'major') return `${major + 1}.0.0`
  if (bump === 'minor') return `${major}.${minor + 1}.0`
  return `${major}.${minor}.${patch + 1}`
}

function replaceOnce(file, pattern, replacement) {
  const content = readFileSync(file, 'utf8')
  const updated = content.replace(pattern, replacement)
  if (updated === content) throw new Error(`${file}: version not found`)
  writeFileSync(file, updated)
}

function writeVersion(version) {
  replaceOnce(PACKAGE_JSON, /("version":\s*")[^"]+(")/, `$1${version}$2`)
  replaceOnce(TAURI_CONF, /("version":\s*")[^"]+(")/, `$1${version}$2`)
  replaceOnce(CARGO_TOML, /^(version = ")[^"]+(")/m, `$1${version}$2`)
  replaceOnce(
    CARGO_LOCK,
    new RegExp(`(name = "${CRATE_NAME}"\\r?\\nversion = ")[^"]+(")`),
    `$1${version}$2`,
  )
}

const current = JSON.parse(readFileSync(PACKAGE_JSON, 'utf8')).version
const tags = new Set(git('tag', '--list', 'v*').split('\n').filter(Boolean))

let version = null
let reason
if (!tags.has(`v${current}`)) {
  version = current
  reason = `v${current} has not been released yet`
} else {
  const log = git('log', '--format=%B%x00', `v${current}..HEAD`)
  const messages = log
    .split('\0')
    .map(message => message.trim())
    .filter(Boolean)
  const bump = decideBump(messages)
  if (bump) {
    version = nextVersion(current, bump)
    reason = `${bump} bump from ${messages.length} commit(s) since v${current}`
  } else {
    reason = `no feat/fix/perf/refactor/revert/breaking commit since v${current}`
  }
}

if (version && process.argv.includes('--write') && version !== current) writeVersion(version)

console.warn(version ? `Release v${version}: ${reason}` : `No release: ${reason}`)
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `release=${version ? 'true' : 'false'}\nversion=${version ?? current}\n`,
  )
}
