# Changelog

Todas las versiones siguen [SemVer](https://semver.org/lang/es/) y los commits [Conventional Commits](https://www.conventionalcommits.org/es/).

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
