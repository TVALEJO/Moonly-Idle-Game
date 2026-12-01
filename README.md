<div align="center">
<img src="./src-tauri/icons/icon.png" width="80" alt="Moonly Idle">

<h1>Moonly Idle</h1>

App de escritorio para automatizar tu cuenta de Steam: idle de horas, farmeo de cromos,
gestor de logros, inventario y juegos gratis. **No necesita el cliente de Steam abierto.**

[Descargar](https://github.com/TVALEJO/Moonly-Idle-Game/releases/latest) ·
[Reportar un problema](https://github.com/TVALEJO/Moonly-Idle-Game/issues) ·
[Privacidad](PRIVACY.md)

</div>

## Instalación

1. Descarga el instalador (`Moonly Idle_x.y.z_x64-setup.exe`) desde
   **[Releases](https://github.com/TVALEJO/Moonly-Idle-Game/releases/latest)**.
2. Ejecútalo y sigue los pasos.
3. Inicia sesión con **Steam Sign-in** (usuario y contraseña o QR, sin cliente de Steam) o con
   **Local Sign-in** (usa el cliente de Steam abierto en tu PC, solo Windows).

## Funciones

| Función | |
|---|---|
| Inicio de sesión con QR o usuario/contraseña + Steam Guard, sin cliente de Steam | ✅ |
| Idle de horas en varios juegos a la vez | ✅ |
| Farmeo automático de cromos | ✅ |
| Gestor de logros y desbloqueo automático (un juego a la vez) | ✅ |
| Inventario: ver cromos, duplicados y precios del mercado | ✅ |
| Aviso de juegos gratis | ✅ |
| Estado de Steam (en línea, ausente, invisible…) mientras idleas | ✅ |
| Bandeja del sistema, atajos de teclado, varios idiomas | ✅ |

Las **cookies de Steam Community** (necesarias para cromos e inventario) se introducen a mano en
*Ajustes → Credenciales de Steam*.

## Desarrollo

Requisitos: Node 22+, pnpm, Rust (MSVC), .NET 8 SDK y Visual Studio Build Tools con C++.

```powershell
pnpm install
pnpm build:libs   # compila SteamUtility (el agente de Steam en C#)
pnpm td           # abre la app en modo desarrollo
pnpm tb           # genera el instalador en src-tauri/target/release/bundle/
```

Estructura:

- **`src/`**: interfaz (Next.js en modo export + HeroUI).
- **`src-tauri/`**: aplicación nativa en Rust (Tauri 2).
- **`libs/SteamUtility/`**: agente en C# con [SteamKit2](https://github.com/SteamRE/SteamKit) que
  habla con Steam.

## Versiones

Seguimos [SemVer](https://semver.org/lang/es/): `MAYOR.MENOR.PARCHE`, calculado de los
[Conventional Commits](https://www.conventionalcommits.org/es/): `fix` sube el parche, `feat` la
menor y un cambio incompatible (`!` o `BREAKING CHANGE`) la mayor.

Cada merge a `main` publica la Release sola (`.github/workflows/release.yml`). La app instalada
revisa GitHub cada 5 minutos y **se actualiza sola en segundo plano**: al abrirse, o en cuanto no
esté idleando a mano, farmeando cromos ni desbloqueando logros. Cada actualización va firmada y la
app rechaza cualquier archivo que no lleve la firma de Moonly Idle.

## Licencia y créditos

Moonly Idle es una versión modificada de
**[Steam Game Idler](https://github.com/zevnda/steam-game-idler)** de zevnda y se distribuye bajo
la **Elastic License 2.0** ([LICENSE](LICENSE)). Los cambios están descritos en
[NOTICE.md](NOTICE.md). Moonly Idle no incluye ni desbloquea las funciones de pago del proyecto
original.

## Aviso

Cualquier automatización de una cuenta de Steam es **bajo tu propia responsabilidad**. Moonly Idle
no está afiliado a Valve, Steam ni zevnda.
