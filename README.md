# Beat Matcher

Entrenador de **beatmatching**: dos platos reproducen loops de batería a velocidades distintas y
tienes que igualar su tempo con el pitch y alinear los golpes de oído (con audífonos: el plato 1
suena en el oído izquierdo y el plato 2 en el derecho).

- **Niveles** (recomendado para empezar): 8 niveles con explicación, objetivos, 1–3 estrellas,
  consejos concretos al terminar ("el plato 2 va 0,8 BPM rápido: pulsa S unas 7 veces") y progreso
  guardado. Del tempo con pantallas al nivel maestro, a ciegas y contrarreloj.
- **Modo libre**: Auto Match (todo / pitch / posición), BPM visibles y cambio de tema por plato.
- **Modo entrenamiento**: sin ayudas; al pulsar _Analizar_ ves la diferencia de BPM, el error, el
  desfase total, el periodo de deriva y la "escalera" de beats.
- **Consola moderna y responsive** (celular vertical/horizontal, tablet, escritorio), sin marcas.
- **Todo se puede tocar con el teclado** y cada jugador puede reasignar las teclas.
- **Interfaz en español, inglés y francés.**
- **Panel de administración** (`/admin`) protegido por una sola clave maestra: biblioteca de temas,
  enfrentamientos (qué tema suena en el plato 1 y cuál en el plato 2, ordenables arrastrando) y
  ajustes del juego.

## Stack

| Capa       | Tecnología                                                                     |
| ---------- | ------------------------------------------------------------------------------ |
| Monorepo   | pnpm workspaces, TypeScript 6 (estricto), ESLint 10, Prettier                  |
| Motor      | `packages/engine`: física de los platos, matemáticas de beats, compatibilidad  |
| Contratos  | `packages/shared`: esquemas Zod 4 compartidos entre API y web                  |
| API        | `apps/api`: Node 26, Fastify 5, Drizzle ORM, PostgreSQL 18 (o PGlite embebido) |
| Web        | `apps/web`: React 19, Vite 8, Tailwind CSS 4, zustand, dnd-kit, Web Audio API  |
| Pruebas    | Vitest 5 (unitarias + integración), Testing Library, MSW 3, Playwright (E2E)   |
| Despliegue | Docker multi-stage + docker compose (nginx + API + Postgres)                   |

## Ejecutar en local (sin Docker)

Requisitos: Node 26 y pnpm 12.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env   # cambia ADMIN_MASTER_KEY
pnpm dev
```

- Juego: http://localhost:5173
- Panel de administración: http://localhost:5173/admin (entra con `ADMIN_MASTER_KEY`)
- API: http://localhost:3000/api/health

Sin `DATABASE_URL` la API usa **PGlite** (PostgreSQL embebido) en `apps/api/data/pglite`, así que
no necesitas instalar ninguna base de datos. Al arrancar por primera vez se cargan los 420 loops
del catálogo y se descargan sus audios (~85 MB) a `apps/api/media` en segundo plano; el juego
usa los que ya estén disponibles. Puedes ver el progreso y relanzar la descarga desde el panel.

## Despliegue local de producción (sin Docker)

```bash
pnpm deploy:local          # build de producción + API (:3000) + web (:8080) en segundo plano
pnpm deploy:local:status
pnpm deploy:local:stop
scripts/local-deploy.sh logs
```

Usa la misma base (`apps/api/data/pglite`) y los mismos audios (`apps/api/media`) que `pnpm dev`, así
que no vuelve a descargar nada. Juego en http://localhost:8080 y admin en http://localhost:8080/admin.

## Ejecutar con Docker

```bash
cp .env.example .env        # define ADMIN_MASTER_KEY y POSTGRES_PASSWORD
docker compose up -d --build
```

- Juego: http://localhost:8080 · Admin: http://localhost:8080/admin
- Servicios: `web` (nginx: SPA + proxy `/api` + audios), `api` (Fastify), `db` (PostgreSQL 18).
- Volúmenes: `pgdata` (base de datos) y `media` (audios, compartido entre `api` y `web`).

Modo híbrido para desarrollo: solo Postgres en Docker y las apps en local.

```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d db
DATABASE_URL=postgres://beatmatcher:<POSTGRES_PASSWORD>@localhost:5432/beatmatcher pnpm dev
```

## Producción (beatmatcher.spacify.mx)

Servidor `217.15.170.201`, repo en `/opt/beatmatcher`, stack de `docker compose` publicado solo en
`127.0.0.1:8090` (`WEB_PORT=127.0.0.1:8090` en `.env`) detrás del nginx del servidor con SSL de
certbot ([`deploy/nginx-beatmatcher.spacify.mx.conf`](deploy/nginx-beatmatcher.spacify.mx.conf)).
El `.env` del servidor (claves y `COOKIE_SECURE=true`) no está en git.

- **Automático**: cada push a `main` con el CI en verde dispara `.github/workflows/deploy.yml`, que
  entra por SSH y ejecuta `scripts/deploy-prod.sh` (`git pull` + `docker compose up -d --build`).
  También se puede lanzar a mano desde la pestaña Actions.
- **Manual** en el servidor: `scripts/deploy-prod.sh`.
- Secrets del repo: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`. La clave
  está restringida en `authorized_keys` a ejecutar solo `scripts/deploy-prod.sh`.

## Panel de administración

1. **Temas**: busca y filtra, escucha, edita título/BPM/categoría/offset del primer beat, activa o
   desactiva, sube tus propios audios (mp3, wav, ogg, m4a, flac; máx. 20 MB) y sincroniza los
   audios del catálogo.
2. **Enfrentamientos**: elige qué tema va en el **plato 1** y cuál en el **plato 2**. El panel te
   dice si se pueden mezclar (±pitch y al menos un loop de batería) y a qué BPM conviene.
   Ordénalos arrastrando o con las flechas.
3. **Ajustes**: modo de selección, rango de pitch, física y teclas por defecto.

Modos de selección:

| Modo                               | Qué hace                                                                                              |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Aleatorio compatible** (defecto) | Elige al azar entre tus enfrentamientos activos; si no hay ninguno, arma parejas compatibles al azar. |
| **Secuencia**                      | Recorre tus enfrentamientos en el orden en que los acomodaste.                                        |
| **Solo biblioteca**                | Ignora los enfrentamientos y arma parejas compatibles al azar.                                        |

## Teclado (por defecto)

Estilo software de DJ: se controla el **plato activo** (resaltado en pantalla).

| Tecla                | Acción (plato activo)                                                           |
| -------------------- | ------------------------------------------------------------------------------- |
| `W` / `S`            | Subir / bajar BPM (pasos finos de 0,05 %)                                       |
| `E` / `D`            | Subir / bajar BPM (pasos de 0,5 %)                                              |
| `R`                  | Pitch a 0 %                                                                     |
| `←` / `→` (mantener) | Frenar / empujar el plato (progresivo: suave al tocar, más fuerte si mantienes) |
| `↓` (mantener)       | Sujetar el disco                                                                |
| `↑`                  | Inicio / parada                                                                 |
| `Espacio`            | Cambiar de plato activo (o toca el plato en pantalla)                           |

Por plato: `1` / `0` encendido · `Q` / `P` inicio-parada · `C` / `,` otro tema · `2` `3` / `8` `9` volumen.
Generales: `L` niveles · `F` libre · `T` entrenamiento · `H` analizar / comprobar · `J` reintentar ·
`N` siguiente · `G` `V` `B` auto match (todo / pitch / posición) · `Y` mostrar BPM · `Esc` atrás ·
`` ` `` / `º` controles de teclado.

Las teclas se identifican por su posición física (funcionan igual en teclados en español, francés o
inglés). Todo se puede reasignar desde **Teclado**; el admin puede definir otras teclas por defecto. En
celular, los botones ◀ ▶ junto a cada plato hacen lo mismo que las flechas.

## Precisión del empate (lo esencial)

- **Rejilla exacta**: cada loop se reproduce recortado a un número entero de beats desde su primer
  golpe (Web Audio `loopStart`/`loopEnd`). Sin esto, el relleno de los MP3 desfasa hasta ~300 ms.
- **Cambios agendados**: velocidad y saltos se programan en un instante exacto del reloj de audio y
  la posición se modela con la misma precisión float32 que usa Web Audio.
- **Análisis de audio** (`analyseLoop`): confirma o corrige el BPM y el primer golpe de cada loop.
  Catálogo: 396 verificados, 7 corregidos y 17 dudosos (fuera de los niveles hasta que el admin los
  revise en el panel con "Analizar" o "Marcar como verificado").
- Verificado con audio real en Chrome: tras el auto match, los golpes de los dos platos coinciden con
  **≤ 0,16 ms** de error durante 23 s; la posición que usa el juego coincide con lo que suena con
  **≤ 0,44 ms** incluso tras scratch, paradas y empujones.

## Pruebas

```bash
pnpm check              # typecheck + lint + pruebas unitarias y de integración
pnpm test:unit
pnpm test:integration
pnpm test:coverage      # con umbral mínimo de cobertura (80 %)
pnpm test:e2e           # Playwright: levanta API + web con una base temporal
```

Regla del proyecto: **cada funcionalidad nueva lleva pruebas unitarias y de integración** (ver
[CLAUDE.md](CLAUDE.md)). Además:

- **Paridad** con el código original: los puntajes del entrenamiento no cambian.
- **Pruebas de propiedades** (fast-check, miles de casos): el auto match deja BPM idénticos
  (error < 10⁻¹²), W×n + S×n vuelve exactamente al punto de partida, corregir el desfase medido lo
  deja en 0, el empujón mueve la fase lo que predice su integral, 10 minutos sin deriva.
- **Oyente simulado**: reconstruye lo que Web Audio reproduce con nuestras órdenes y comprueba que
  coincide con la posición que usa el juego (< 1 ns) en secuencias aleatorias de cambios.
- **Audio real** (`e2e/specs/audio-truth.spec.ts`): renderiza en Chrome y detecta los golpes; incluye
  un control negativo que demuestra que la prueba detecta la deriva.

## Licencia

MIT. Este proyecto parte de un juego de código abierto bajo licencia MIT; el aviso de copyright
original se conserva en [LICENSE](LICENSE). Los loops del catálogo provienen de terceros: revisa sus
condiciones de uso antes de distribuirlos.
