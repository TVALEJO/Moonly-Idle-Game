# Moonly Idle

App de escritorio para Windows que automatiza tu cuenta de Steam **sin necesitar el cliente de Steam abierto**.

> Estado: **beta 1.0.0**: inicio de sesión, multicuenta e idle de horas.

## Descarga

Descarga el instalador (`Moonly Idle_x.y.z_x64-setup.exe`) desde la página de **[Releases](https://github.com/TVALEJO/Moonly-Idle-Game/releases/latest)** y ejecútalo. No hace falta instalar nada más.

## Funciones

| Función | Estado |
|---|---|
| Sin cliente de Steam (conexión directa con SteamKit2) | ✅ |
| Inicio de sesión con QR o usuario y contraseña + Steam Guard | ✅ |
| Sesión guardada cifrada (DPAPI de Windows; la contraseña nunca se guarda) | ✅ |
| Varias cuentas a la vez (un proceso aislado por cuenta) | ✅ |
| Idle de horas en hasta 32 juegos por cuenta | ✅ |
| Reconexión automática y reanudación del idle | ✅ |
| Se aparta si abres la cuenta en un juego real | ✅ |
| Farmeo automático de cromos | 🔜 |
| Orden de cola personalizado | 🔜 |
| Gestor y desbloqueo automático de logros | 🔜 |
| Inventario y mercado | 🔜 |
| Reclamo automático de juegos gratis | 🔜 |

## Arquitectura

```
React (src/)  ──invoke/eventos──▶  Tauri / Rust (src-tauri/)  ──stdin/stdout JSON──▶  Agente C# (agent/)  ──▶  Steam
```

- **`src/`**: interfaz en React + TypeScript (Vite).
- **`src-tauri/`**: shell nativo en Rust. Lanza un agente por cuenta y reenvía sus mensajes a la interfaz.
- **`agent/`**: proceso .NET 9 con [SteamKit2](https://github.com/SteamRE/SteamKit). Habla con los servidores de Steam.

## Desarrollo

Requisitos: Node 20+, Rust (MSVC), .NET 9 SDK y Visual Studio Build Tools con C++.

```powershell
npm install
npm run app:dev      # compila el agente y abre la app en modo desarrollo
npm run app:build    # genera el instalador en src-tauri/target/release/bundle/nsis/
```

## Versiones

Seguimos [SemVer](https://semver.org/lang/es/): `MAYOR.MENOR.PARCHE`.
- **PARCHE** (1.0.x): correcciones.
- **MENOR** (1.x.0): funciones nuevas compatibles.
- **MAYOR** (x.0.0): cambios incompatibles.

## Aviso

Idlear horas y farmear cromos es una práctica tolerada desde hace años, pero cualquier automatización de una cuenta de Steam es **bajo tu propia responsabilidad**. Las funciones de logros y mercado, cuando lleguen, van contra las condiciones de Steam y pueden suponer restricciones en la cuenta.

Moonly Idle no está afiliado a Valve ni a Steam.
