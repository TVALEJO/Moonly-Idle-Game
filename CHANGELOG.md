# Changelog

Todas las versiones siguen [SemVer](https://semver.org/lang/es/) y los commits [Conventional Commits](https://www.conventionalcommits.org/es/).

## [2.0.0] - 2026-12-01

Moonly Idle se reconstruye sobre la base de Steam Game Idler (zevnda, Elastic License 2.0), sin
ninguna de sus funciones de pago. Ver [NOTICE.md](NOTICE.md).

### Añadido
- Farmeo automático de cromos.
- Gestor de logros y desbloqueo automático (un juego a la vez), con orden personalizado.
- Inventario: cromos, duplicados y precios del mercado.
- Aviso de juegos gratis.
- Inicio de sesión local con el cliente de Steam (Windows), además del inicio sin cliente.
- Estado de Steam (en línea, ausente, invisible…) mientras idleas.
- Bandeja del sistema, atajos de teclado y 12 idiomas.
- Actualizaciones automáticas firmadas desde las Releases de GitHub.
- Registro de cambios dentro de la app con las notas de cada Release.

### Cambiado
- Interfaz nueva (Next.js + HeroUI) y backend nuevo (Tauri 2 + agente SteamUtility en C#).
- Pantalla de inicio de sesión con arte de Steam en alta resolución y las palabras MOONLY / IDLE / UNLOCK / CLAIM.
- Las cookies de Steam Community se introducen a mano en Ajustes → Credenciales de Steam.

### Eliminado
- Todo lo de pago del proyecto base (suscripción PRO, temas, anuncios, cobros).
- Multicuenta con inicio sin cliente: ahora es una cuenta a la vez (en el proyecto base era de pago); se reconstruirá con código propio.
- El agente .NET 9 propio de la v1, sustituido por SteamUtility.

## [1.0.0] - 2026-11-30

Primera versión de Moonly Idle.

### Añadido
- Conexión directa con Steam (SteamKit2), sin necesidad del cliente de Steam.
- Inicio de sesión con código QR o usuario/contraseña + Steam Guard (correo o app móvil).
- Sesión guardada cifrada con DPAPI de Windows; la contraseña nunca se guarda.
- Multicuenta: un proceso aislado por cuenta y selector de cuenta en la barra lateral.
- Biblioteca con portadas, horas jugadas, búsqueda global (Ctrl K) y orden por horas, nombre o uso reciente.
- Banner "Destacado" con los juegos más jugados.
- Idle de horas en hasta 32 juegos por cuenta, con cronómetro y cola editable.
- Reconexión automática y reanudación del idle; se aparta si abres la cuenta en un juego real.
- Pantalla de inicio de sesión con arte de juegos rotativo.
- Interfaz en español, inglés y portugués.
- Barra de título propia integrada en el diseño.
