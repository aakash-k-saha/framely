# Framely

Instagram canvas editor for iPhone, with an on-device AI assistant. The app is moving from on-phone storage to the Framely API (server is the one source of truth); see [docs/PRD.md](docs/PRD.md).

## Layout

- `src/core`: the "backend": project model, commands, validation, executor, undo. Knows only the `AiService` interface.
- `src/ai`: the AI service. Model settings in `src/ai/config.ts`; providers in `src/ai/providers/` (`llama.ts` is the only one the app uses; `mock.ts` is for tests and the eval only).
- `src/ui`, `App.tsx`: Skia canvas, gestures, toolbar and chat.
- `api/`: the Framely API (Node.js, Fastify, Postgres, S3 storage).
- `shared/`: schemas, error codes and header names used by both the app and the API.
- `infra/`: config for the local stack (storage, logging, Grafana). `compose.yaml` runs it.

## Commands

```bash
npm install
npm test             # unit tests for core, the AI service and the data layer
npm run typecheck
npm run web:build    # web preview in dist/ (development only; AI features show the AI error there)
npx expo start       # dev server; the iPhone needs a development build (EAS), not Expo Go
```

## Backend: local stack

Needs Docker Desktop. From the repo root:

```bash
docker compose up -d --build     # Postgres, SeaweedFS (S3), Mailpit, Loki, Alloy, Grafana and the API
curl localhost:5480/ready        # {"status":"ready", ...} once the database and storage answer
docker exec framely-api node dist/publish.js "what changed"   # publish the content release (once, and after content edits)
docker compose down              # stop (data is kept in Docker volumes; add -v to wipe it)
```

| What | Where |
| --- | --- |
| API | http://localhost:5480 (docs at http://localhost:5480/docs) |
| Logs | Grafana at http://localhost:5483, Explore, Loki, query `{service="api"}` |
| Sign-in emails | Mailpit at http://localhost:5484 (SMTP on 5485) |
| Photo storage (S3) | http://localhost:5482, bucket `framely-local` |
| Postgres | `localhost:5481`, database `framely`, user `framely` |

Every container, volume, network and image is named `framely-…` (for example `framely-postgres`, `framely-postgres-data`, `framely-net`), and host ports are 5480 to 5485, so the stack doesn't mix with other apps' containers. The passwords and keys in `compose.yaml` are for this local stack only.

API work without Docker for the API itself: `cp api/.env.example api/.env`, keep Postgres and storage running in Compose,
stop the `api` container, then `npm run api:dev`. Checks: `npm run api:typecheck` and `npm run api:test`. The accounts
tests need a Postgres with an empty `framely_test` database; set `TEST_DATABASE_URL` (default
`postgres://framely:framely-local@localhost:5432/framely_test`). To use the Compose Postgres:
`docker exec framely-postgres createdb -U framely framely_test`, then
`TEST_DATABASE_URL=postgres://framely:framely-local@localhost:5481/framely_test npm run api:test`. Photo tests also
need the Compose storage (`TEST_S3_ENDPOINT`, default `http://localhost:5482`, bucket `framely-test`, created by the tests).

Row-level security: migration 0004 creates the role `framely_app` (no login) and the API serves requests as that
role, which Postgres limits to the signed-in account's rows. The database user in `DATABASE_URL` must be the tables'
owner and allowed to create roles the first time the migration runs (the Compose and CI users are; on a hosted
database use its admin user, or run `CREATE ROLE framely_app NOLOGIN; GRANT framely_app TO <user>;` first). A test
database needs the same.

Backup restore test: `./scripts/restore-test.sh` dumps the database, restores it into a new database and checks every
table's row count and row-level security (local stack by default; set `CONTAINER=""` and the `PG*` variables for a
hosted database).

## Content releases

Templates, trend packs, size presets, text colours, feature flags, the AI's prompts and settings, the four text
fonts, the pictures used on screens, and the Home hero, intro and reminder wording are not in the app: they are a
content release the API serves at `GET /content` (PRD 7.4); fonts and pictures are served at
`GET /content/files/<hash>` and cached on the phone. The source is `api/src/content/source/`, with the files in
`api/content/assets/` (edit there). Publish it with `docker exec framely-api node dist/publish.js "notes"` (after
rebuilding the API image) or `npm -w @framely/api run content:publish -- "notes"`: it checks the content and adds a new
version only when something changed. Until one is published the app shows "Templates aren't ready". A release names
the oldest app version it works with (`MIN_APP_VERSION`); an older app shows "Update Framely". The app loads the
release at start and each time it comes back to the foreground, and keeps it in memory only.

## Errors, AI runs and photo readings

- Every error the app shows uses `ErrorNotice` and a code from `shared/src/errors.ts`. An error with no screen to show
  it on (background photo reading, reminders, the monthly recap) is reported: `src/data/report.ts` sends it to
  `POST /client/errors`, logged in the `client` group. In Grafana: `{service="api"} |= "client_error"`.
- Each AI request on the phone (task, model, content version, time, token counts, outcome; never the prompt or reply)
  is sent in batches to `POST /ai/runs` and kept in the `ai_runs` table for 90 days.
- What the AI reads in a photo is saved once per photo (`PUT /photos/:id/annotation`, table `photo_annotations`); every
  design showing that photo gets it, and the account's other devices hear `photo.annotated`.
- Photo reading starts only after 3 seconds without a touch, stops on a touch and is tried again later; the model is
  unloaded after 60 seconds without a request (`src/ai/config.ts`).

## Signing in (app)

Sign-in is required. The app reads the API address from `EXPO_PUBLIC_API_URL`: `cp .env.example .env.local` and set it
(simulator: `http://localhost:5480`; an iPhone on the same Wi-Fi: `http://<your-mac-name>.local:5480`). Enter any email,
then the 6-digit code from Mailpit (http://localhost:5484). Tokens are kept in the iOS Keychain (`expo-secure-store`),
which is native code, so the app needs a new development build after pulling this change. Google sign-in on the
phone waits for a Google OAuth iOS client id; the API turns it on with `GOOGLE_CLIENT_IDS`.

Designs and photos are kept on the server only. Photos upload straight to storage with signed links, so an iPhone
must reach storage too: start the stack with `FRAMELY_PUBLIC_HOST=<your-mac-name>.local docker compose up -d`
(the simulator works with the default, `localhost`). Download my data is in the Account sheet.

The web preview (`npx setup-skia-web public && npx expo start --web`) talks to the same local API, which allows
`http://localhost:8081` through `WEB_PREVIEW_ORIGINS`.

## Install on your own iPhone with a free Apple ID

Local builds (`npx expo prebuild` / `npx expo run:ios`) are set up for a free Apple ID ("Personal Team") by
`plugins/withFreeAppleId.js`. It removes the entitlements a Personal Team cannot sign: push (aps-environment;
the app's notifications are local and still work), Associated Domains (shared layout links open the web page
instead of the app), and the llama.rn memory entitlements. EAS cloud builds are not changed.

- `FRAMELY_PAID_TEAM=1 npx expo prebuild --clean`: keep every entitlement (paid team, local build).
- Bundle ID: a free build uses `com.aakashksaha.framely.<your Mac user name>`, so testers don't clash. Set
  `FRAMELY_BUNDLE_ID=...` to choose one.
- `FRAMELY_TRY_MEMORY=1 npx expo prebuild --clean`: free build that still asks for the memory entitlements, to test
  whether a Personal Team accepts them.

A free Apple ID's install expires after 7 days: connect the phone and run the build again (app data is kept).
The AI model ships inside the app: run `scripts/get-models.sh` before building. A build without `./models` still
runs, but every AI feature shows "AI isn't available" (AI_MODEL_MISSING); there are no built-in rules and no
other folder the app reads a model from. The app keeps nothing in its Documents folder: designs, photos and
settings live on the server, and files an older build left there are deleted at start.

```bash
npm install
npx expo prebuild --platform ios --clean
npx expo run:ios --device --configuration Release
```
