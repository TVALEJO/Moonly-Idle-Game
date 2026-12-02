# Desarrollo de Moonly Idle

Estado del proyecto, hoja de ruta y forma de trabajar. Última actualización: 2 de diciembre de 2026
(v2.6.0).

## La idea

Moonly Idle es un idler de Steam hecho con Tauri 2 + Rust, Next.js + HeroUI v3 + zustand +
i18next y un componente en C# (SteamUtility, con SteamKit2). Parte de Steam Game Idler 6.6.0 de
zevnda (Elastic License 2.0, ver [NOTICE.md](NOTICE.md)), sin la parte de pago y con la marca
Moonly.

La meta es superar a Steam Game Idler con **todas las funciones gratis para todos**: sin planes,
sin pagos y sin anuncios.

- Steam Game Idler se usa **solo como referencia** para comparar funciones y experiencia.
- Nunca se copia su código de pago ni se activa el código bloqueado que conserva este repo. Por
  ejemplo, nunca se sube `MAX_CONCURRENT_GAMES`.
- Cada función se reescribe con código propio y debe quedar mejor que la original.

## Reglas de trabajo

- **Todo vive en GitHub.** Se hace push después de cada paso.
- **Cada cambio sigue este flujo:**
  1. Rama `feat/…`, `fix/…` o `docs/…`, con commits en formato
     [Conventional Commits](https://www.conventionalcommits.org/).
  2. Pull request con el CI (`.github/workflows/ci.yml`) en verde.
  3. Fusión local: rebase sobre `main`, `git merge --ff-only` y `git push origin main`. No se usa
     el botón de merge de GitHub ni `gh pr merge`, y no se hace force-push.
  4. Si la rama se rebasó, el PR se cierra con «Merged into main as <hash> (rebased onto vX)».
- **Releases automáticos.** `.github/workflows/release.yml` decide la versión en cada push a
  `main` con `scripts/release-version.mjs`:

  | Commit | Versión |
  |---|---|
  | `feat` | sube la menor |
  | `fix`, `perf`, `refactor`, `revert` | sube el parche |
  | `docs`, `ci`, `chore`, `test`, `style`, `build` | no publica |

  El workflow crea la etiqueta, el Release firmado y el `latest.json` que usa el actualizador de
  la app.
- **Autoría.** Los commits van solo a nombre de TVALEJO. En el repo no hay firmas
  `Co-Authored-By` de herramientas ni archivos de configuración de asistentes.
- **Credenciales de Steam:**
  - se guardan cifradas en el PC;
  - nunca aparecen en los logs ni se envían a terceros;
  - se borran con un solo clic.
- **Al cerrar cada fase** se explica qué cambió, cómo probarlo y qué falta.
- **Código:** organizado por módulos, sin duplicar código y sin inventar APIs. Si algo no es
  viable, se dice.

## Lo hecho

| Fase | Contenido | Versión |
|---|---|---|
| 1 | Corregido el fondo transparente en todas las pantallas | v2.0.3 |
| 2 | Credenciales de Steam automáticas: inicio de sesión oficial (también con QR), renovación sola, borrado con un clic | v2.1.0 |
| 3 | Personalización: 8 temas propios, 8 fuentes y fondo personalizado con vista previa, oscurecido, desenfoque y control de contraste | v2.2.0 |
| 4.1 | Estado de juego personalizado, con vista previa en la lista de amigos | v2.3.0 |
| 4.2 | La lista de juegos se actualiza sola y marca los nuevos con «Nuevo» | v2.4.0 |
| 4.3 | Farmeo automático de cartas | v2.5.0 |
| 4.4 | Canje automático de juegos gratis e historial de canjes (pestañas Disponibles/Historial) | v2.6.0 |

## Lo que falta

En este orden.

### Fase 4: funciones de Steam

5. **Multicuenta.** Hasta 10 cuentas para todos, con cambio rápido entre ellas. Hoy el límite es
   `MAX_AGENT_ACCOUNTS = 1` en `src/shared/utils/accountLimits.ts`.
6. **Logros en varios juegos a la vez,** con un motor propio que muestre el progreso de cada juego.
   Sustituye al motor heredado (`src-tauri/src/achievement_unlocker/manager.rs`) sin subir
   `MAX_CONCURRENT_GAMES`.
7. **Importar tiempos de desbloqueo de logros,** con código propio que sustituya a
   `import_timings.rs`.
8. **Funciones nuevas que Steam Game Idler no tiene:**
   - monitor de cartas de intercambio;
   - lista de objetos duplicados del inventario;
   - crear todas las insignias de una vez.
9. **Temas animados.**

### Fase 5: funciones con servidor propio

Van al final y no se deben olvidar.

- Rol de Discord.
- Soporte en vivo.

Los planes de pago y los anuncios están descartados.

## Comprobaciones antes de cada PR

### Rust

Se ejecutan dentro de `src-tauri`:

```sh
cargo fmt
cargo clippy --all-targets -- -D warnings
cargo test
```

En Windows hay que apuntar la variable `RC` al `rc.exe` del Windows SDK, porque si no falla la
compilación. Por ejemplo:
`C:/Program Files (x86)/Windows Kits/10/bin/10.0.26100.0/x64/rc.exe`.

### Frontend

```sh
npx prettier --write <archivos>
npx tsc --noEmit
npx eslint --max-warnings=0 src
node scripts/check-i18n.mjs
npx next build
```

### Traducciones

- Los textos nuevos van al menos en `src/i18n/locales/en-US.json` y `es-ES.json`.
- `check-i18n` rechaza textos repetidos en inglés. En vez de repetirlos, se reutilizan las claves
  `common.*`, como `common.actions.clear`.

### Logs de la app

`%APPDATA%\com.moonly.idle\logs\`
