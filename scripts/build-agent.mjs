// Publishes the C# Steam agent as a single self-contained exe and places it where
// Tauri expects a sidecar: src-tauri/binaries/moonly-agent-<target-triple>.exe
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const triple = 'x86_64-pc-windows-msvc'
const rid = 'win-x64'
const outDir = join(root, 'agent', 'bin', 'publish')

const dotnet = existsSync('C:\\Program Files\\dotnet\\dotnet.exe') ? 'C:\\Program Files\\dotnet\\dotnet.exe' : 'dotnet'

execFileSync(
  dotnet,
  [
    'publish',
    join(root, 'agent', 'Moonly.Agent.csproj'),
    '-c', 'Release',
    '-r', rid,
    '--self-contained', 'true',
    '-p:PublishSingleFile=true',
    '-p:EnableCompressionInSingleFile=true',
    '-p:DebugType=none',
    '-o', outDir,
    '--nologo',
    '-v', 'q',
  ],
  { stdio: 'inherit', env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1' } },
)

const binDir = join(root, 'src-tauri', 'binaries')
mkdirSync(binDir, { recursive: true })
const target = join(binDir, `moonly-agent-${triple}.exe`)
copyFileSync(join(outDir, 'moonly-agent.exe'), target)
console.log(`Agente listo: ${target}`)
