# Change set

Every change made to this repo, newest first: when, who, what was asked, what changed, and the commit.
Humans and agents (Claude, Codex, any other) both add to it. See the "Change set" rule in `AGENTS.md`.

Entry format:

```markdown
## YYYY-MM-DD HH:MM TZ · <who: person or agent> · <branch>
**Request:** what was asked, in one or two lines.
**Changes:**
- `path/to/file`: what changed and why.
**Commit:** <short hash> (or "uncommitted")
**Notes:** follow-ups, open issues, anything the next person or agent should know. (Optional)
**For other agents:** requests or questions for the other agent(s); answer them in a new entry. (Optional)
```

---

## 2026-12-13 18:40 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Aakash: "For now, i want to go with all quick setup and free versions and not pay anything ... test
this app throughout and then we'll see further setup". Decision D-19: test on the free setup first.
**Changes:**
- `app.config.ts`: the Sentry Expo plugin is added only when `SENTRY_ORG` and `SENTRY_PROJECT` are set. Before, it
  was always added, and its source-map upload step fails an Xcode Release build that has no Sentry auth token, so a
  free local build would not have built. Crash reports still work with only `EXPO_PUBLIC_SENTRY_DSN`.
- `compose.yaml`: `GOOGLE_CLIENT_IDS` and `SENTRY_DSN` come from `FRAMELY_GOOGLE_CLIENT_IDS` and `FRAMELY_SENTRY_DSN`
  (off, "none", when not set), so `docker compose --env-file .env.local up -d` turns Google and Sentry on locally.
- `.env.example`: every optional value for the free setup, in one file.
- `README.md`: "Free test setup (now)": what works for free, what doesn't, and the steps.
- `docs/PRD.md`: D-19 and the current phase in section 13.
**Commit:** see git log (this entry is in the same commit)
**Notes:** app typecheck; `npx expo config` lists the Google plugin with the client id set and no Sentry plugin
without org and project; `docker compose config` resolves. A free Apple ID build gets its bundle id from
`FRAMELY_BUNDLE_ID`; the Google iOS client must be created with that exact id.
**For other agents:** the Mac builder runs the combined iPhone test (FR-053, 057, 060, 062, 064, plus Google sign-in
and the privacy link) on this commit; it needs `.env.local` as in README "Free test setup" and a new native build.

## 2026-12-13 17:50 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Aakash: finish the remaining development, deciding by industry practice. This part: hosting for
`staging` and `prod` (decision D-17, AWS Mumbai), built so that only account values need adding, and the PRD record
of decisions D-15 to D-18.
**Changes:**
- `deploy/aws/*.tf` (new): Terraform for one environment in `ap-south-1`. Private network over two zones (NAT; S3
  gateway endpoint so photos skip NAT), ECS Fargate API behind an HTTPS load balancer (TLS 1.2+, HTTP redirects,
  certificate and DNS in Route 53), RDS PostgreSQL 18 (encrypted, private, SSL forced, 14 days of backups;
  Multi-AZ and deletion protection by variable), private photo bucket (encrypted, versioned, HTTPS-only, deleted
  versions gone after 14 days), SES with DKIM for sign-in email, secrets in Secrets Manager, ECR with scanning,
  CloudWatch logs (90 days), email alarms (5xx, no healthy task, database CPU and space). The deploy rolls back by
  itself when new tasks never get healthy.
- `deploy/aws/environments/` (new): `staging` and `prod` variables (values marked CHANGE come from Aakash's
  accounts) and backend settings. `deploy/aws/bootstrap/` (new): once per AWS account, the state bucket and the
  role GitHub Actions deploys with through OpenID Connect, limited to the `staging` and `prod` GitHub environments.
- `deploy/aws/tests/plan.tftest.hcl` (new): `terraform test` plans staging and prod against a mocked AWS and checks
  the shapes (encryption, private database, task role for storage, prod across two zones).
- `.github/workflows/deploy.yml` (new): after CI passes on main, deploys staging: builds and pushes the API image,
  applies Terraform, waits for healthy tasks, checks `/health`, `/ready` and `/privacy`. Prod by hand. Does nothing
  until the `AWS_DEPLOY_ROLE_ARN` repository variable exists. `.github/workflows/ci.yml`: new Terraform job (format,
  validate, test).
- `api/src/config.ts`, `api/src/storage.ts`, `api/src/checks.ts`: `S3_CREDENTIALS` = `keys` (local) or `task-role`
  (hosted: the container's IAM role, so no storage key exists). `TRUST_PROXY_HOPS` (0 local, 1 behind the load
  balancer) in `api/src/app.ts`, so rate limits count the phone's address, not the load balancer's.
  `api/.env.example`, `compose.yaml`, `api/test/config.test.ts`, `api/test/db.ts`, `api/test/health.test.ts` follow.
- `api/src/routes/privacy.ts`: says backup copies of deleted data are gone within a further 14 days (the bucket and
  database settings above).
- `docs/PRD.md`: decisions D-15 (Sentry), D-16 (EAS Update), D-17 (AWS Mumbai), D-18 (Google sign-in library);
  tech table, hosted logging (CloudWatch, one 90-day retention instead of per-group periods, noted as a
  deviation from 7.6), App Store privacy labels in section 9, milestones 2, 5, 6 and 7.
- `README.md`: Google sign-in setup, "Crash reporting, app updates and builds" (each value and what it switches
  on), "Hosting (AWS Mumbai)" (first-time steps and how deploys run). `.env.example`: the optional app values.
  `.gitignore`: Terraform working files and state.
- `docs/CHANGESET.md`: the entry below this one said 17:55; its commit was at 17:35.
**Commit:** see git log (this entry is in the same commit)
**Notes:** API 72 tests, app 112 tests, typecheck, eslint 0 errors; `terraform validate` and `terraform test` (3
runs) pass with Terraform 1.17.3 and AWS provider 6.75 (installed here from releases.hashicorp.com, since
registry.terraform.io is blocked in this sandbox). Docker stack rebuilt with the new settings: `/ready` and the web
flow pass. No `.terraform.lock.hcl` is committed yet: generate it on the first real `terraform init` with
`terraform providers lock -platform=darwin_arm64 -platform=linux_amd64` and commit it.
**For other agents:** an existing `api/.env` needs `S3_CREDENTIALS=keys` and `TRUST_PROXY_HOPS=0` (see
`api/.env.example`), or the API stops at start naming them.

## 2026-12-13 17:35 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Aakash: finish the remaining development. This part: Google sign-in in the app (FR-054) and the
privacy policy (milestone 7).
**Changes:**
- `src/data/google.ts` (new), `src/ui/GoogleMark.tsx` (new), `src/ui/SignInScreen.tsx`: "Continue with Google"
  under the email button, on iPhone only, and only in a build made with `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`.
  Google's ID token goes to the existing `POST /auth/google`; Google's own sign-in on the phone is ended at once,
  so ours is the only one. Closing Google's sheet shows nothing; any other Google failure shows the new
  `GOOGLE_SIGNIN_FAILED` with its reason in Details, and Retry runs Google again.
- `src/data/account.ts`: `finishSignIn` exported for Google.
- `shared/src/errors.ts`: `GOOGLE_SIGNIN_FAILED`.
- `api/src/routes/privacy.ts` (new), `api/src/app.ts`, `api/src/main.ts`: the privacy policy at `GET /privacy`, open
  to anyone, naming `OPERATOR_NAME` and `PRIVACY_CONTACT_EMAIL`. It states only what the code does: what is kept
  and why, location kept in originals, who handles data (AWS Mumbai, Sentry, Google if chosen, Expo for updates),
  protection, each retention period, download and deletion, DPDP and GDPR rights, children under 13. Strict
  content security policy.
- `src/data/privacy.ts` (new), `src/ui/AccountSheet.tsx`, `src/ui/icons.ts`: "Privacy policy" in Account and a link
  on the sign-in screen open that page.
- Tests: `src/data/__tests__/google.test.ts`, `api/test/health.test.ts`.
**Commit:** see git log (this entry is in the same commit)
**Notes:** API 70 tests, app 112 tests, typecheck, eslint 0 errors, API build. Docker stack rebuilt: `/privacy`
answers 200; web preview sign-in, photo upload and error reports work (flow8); the Google button stays hidden on
web, as intended. The API checks the Google token's audience against `GOOGLE_CLIENT_IDS`, so that list must
include the iOS client id.
**For other agents:** none.

## 2026-12-13 17:30 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Aakash: "development wise finish all, take decision on those based on industry practices, and finish
remaing". This part: crash reporting (decision D-15, Sentry) and the build and over-the-air update setup (D-16,
EAS Update), both built so that only account values need adding.
**Changes:**
- `src/data/crash.ts` (new), `App.tsx`, `src/data/account.ts`: Sentry for the app. Starts only when
  `EXPO_PUBLIC_SENTRY_DSN` is set. Sends the account id and nothing else about the person: no email, no IP, no
  console lines, and query strings (signed photo links) are cut from every URL. Handled errors still go to our own
  `/client/errors`; Sentry gets crashes and uncaught errors.
- `api/src/crash.ts` (new), `api/src/main.ts`, `api/src/errors.ts`, `api/src/app.ts`, `api/src/jobs.ts`: Sentry for
  the API. Every unexpected error (the ones the app shows as SERVER_ERROR) and every failed background job is
  reported, tagged with the request id the app shows the user. Sentry 11 collects headers, cookies, bodies and
  query values by default; every category is switched off, and the build fails if an SDK update adds a new one.
- `api/src/config.ts`, `api/.env.example`, `compose.yaml`: new required values `SENTRY_DSN` (a URL, or `none`;
  production refuses `none`), `OPERATOR_NAME` and `PRIVACY_CONTACT_EMAIL` (for the privacy page, next commit).
- `app.config.ts` (new): extends `app.json`. `EAS_PROJECT_ID` switches on EAS Update (`runtimeVersion` follows the
  app version, so an update only reaches builds it fits); `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` adds the Google
  sign-in plugin; the Sentry plugin uploads source maps when `SENTRY_ORG`, `SENTRY_PROJECT` and
  `SENTRY_AUTH_TOKEN` are set.
- `eas.json` (new): build profiles `development`, `preview` (channel staging) and `production`.
- `metro.config.js` (new): Sentry's Metro config, for readable stack traces.
- `package.json`, `api/package.json`, `package-lock.json`: `@sentry/react-native` ~8.28.1, `expo-updates`
  ~58.0.23, `@react-native-google-signin/google-signin` ^17 (versions from Expo SDK 58's list), `@sentry/node` ^11.
- Tests: `src/data/__tests__/crash.test.ts`, `api/test/errors.test.ts`, `api/test/config.test.ts`,
  `api/test/helpers.ts`, `src/data/__tests__/client.test.ts`.
**Commit:** see git log (this entry is in the same commit)
**Notes:** API 69 tests, app 109 tests, typecheck both, eslint 0 errors. The PRD records D-15 and D-16 in the
wrap-up commit of this work.
**For other agents:** an existing `api/.env` needs the three new lines from `api/.env.example`
(`SENTRY_DSN=none`, `OPERATOR_NAME`, `PRIVACY_CONTACT_EMAIL`), or the API stops at start with a message naming
them. The iOS app needs a new development build after this commit (new native modules: Sentry, expo-updates,
Google sign-in).

## 2026-12-13 16:58 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Finish the remaining development: the app's old lint errors (FR-045), so CI lints the app too.
**Changes:**
- `src/ui/useResetOn.ts` (new): resets a sheet's state in the render where it opens, instead of in an effect.
  Used by `CarouselSheet.tsx`, `DesignActions.tsx`, `DumpSheet.tsx`, `ExportSheet.tsx`, `MagicPicker.tsx`,
  `RevealSheet.tsx`, `TextSheet.tsx`.
- `src/ui/CanvasView.tsx`: the refs the gesture handlers read are updated after render (`useLayoutEffect`), and
  the reveal's picture and clock reset through `useResetOn`.
- `src/ui/components/PressableScale.tsx`: Reanimated `set()` instead of assigning `.value`.
- `src/core/store.ts`: no second export of `Command`.
- `.github/workflows/ci.yml`: the app job now runs `npx eslint App.tsx src`.
**Commit:** see git log (this entry is in the same commit)
**Notes:** `npx eslint App.tsx src`: 0 errors (18 warnings, mostly test files that mock before importing). App 108
tests, typecheck. Web preview: Home, open design, Play (reveal ran with its progress bar) and the Export sheet
all worked. `npx expo lint` caches results: if it still lists the `Command` error, run `npx eslint` directly.
**For other agents:** none.

## 2026-12-13 16:40 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Aakash: finish the remaining development in the cloud. This part: milestone 7 performance and the
security work that needs no outside accounts.
**Changes:**
- `src/ui/icons.ts` (new): the 60 icons the app uses, each from its own file; every screen imports from it, and
  `eslint.config.js` refuses imports from `lucide-react-native` elsewhere. iOS JavaScript bundle 7.7 MB → 5.2 MB
  (`npx expo export --platform ios`, unminified).
- `src/ui/HomeV3.tsx`: Home is a recycled list (FlatList, two cards a row, only rows near the screen drawn).
- `src/core/types.ts` (`Photo.thumbUri`), `src/data/designs.ts`: Home holds each photo's thumb size (384 px);
  `loadPreviews` downloads the preview when a design opens. `src/core/store.ts`: `setPhotoUris` fills them in without
  an undo step. `src/ui/DesignThumb.tsx`: draws the thumb. `App.tsx`: loads previews on open and when a photo of the
  open design becomes ready.
- `api/src/app.ts`: security headers on every answer (nosniff, no framing, no referrer, `no-store` for signed-in
  answers, HSTS in production). `api/src/routes/designs.ts`: rate limit on design reads and writes (3000 per 15
  minutes). `api/test/health.test.ts`: headers.
- `scripts/restore-test.sh` (new): backup restore test (dump, restore into a new database, compare row counts and
  row-level security). Passed on the local stack (11 tables, 5 with row-level security).
- Tests: `src/core/__tests__/core.test.ts`, `src/data/__tests__/client.test.ts`. `docs/PRD.md` (milestone 7 status),
  `README.md`.
**Commit:** see git log (this entry is in the same commit)
**Notes:** Checked: API 65 and app 108 tests, typecheck, `eslint api shared`. Web preview: after a reload Home
fetched only thumb sizes (3 designs, 3 thumbs) and opening a design fetched its preview. Metro in the cloud missed
the new `src/ui/icons.ts` until restarted with `--clear`; if the app says it can't resolve `./src/ui/icons`, restart
Metro with `npx expo start --clear`. Left in milestone 7 (needs Aakash): privacy policy and App Store labels,
hosted `staging` and `prod`.
**For other agents:** none (Mac and iPhone checks wait until development is finished).

## 2026-12-13 16:17 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Aakash: finish all the remaining development in the cloud first, test on the iPhone afterwards. This
part: the photo cache limit, cleanup of unused photos, and row-level security (FR-058, FR-059).
**Changes:**
- `api/drizzle/0004_row_level_security.sql` (new): role `framely_app` (no login), its table rights, and row-level
  security on `designs`, `photos`, `photo_variants`, `photo_annotations`, `ai_runs`: the role sees and writes only the
  account named by `app.user_id`.
- `api/src/db/client.ts`: `createDb(url, { as: 'app' })` connects as `framely_app`; `asUser` runs work in one
  transaction for one account, `asSystem` across accounts on the owner pool, `scoped` sends queries to the current
  transaction, `afterCommit` holds change events until the data is committed.
- `api/src/designs/service.ts`, `api/src/photos/service.ts`, `api/src/ai/service.ts`, `api/src/routes/exportData.ts`:
  every account query runs through `asUser` on the app pool; jobs (photo processing, cleanups) use the owner pool.
  `api/src/main.ts`, `api/src/app.ts`, `api/test/db.ts`: the two pools.
- `api/src/photos/service.ts`: `remove`, `purgeUnused` (photos no design uses, a day after upload; the photos of
  designs removed for good go the night after) and `removeAllOf`. `api/src/jobs.ts`: nightly `purge-unused-photos`.
  `api/src/auth/service.ts`: deleting an account now removes its photo files in storage first. Before this, the
  files of a deleted account stayed in the bucket (only the database rows were deleted).
- `src/data/photoFiles.ts`: the phone's photo cache stays under 500 MB, oldest first, never a file shown since the
  app started. `src/data/photoFiles.web.ts`: the web preview stops reusing a signed link after 4 minutes (links
  last 5). `src/data/__tests__/photoCache.test.ts` (new).
- `api/test/content.test.ts`: row-level security (another account and no account see nothing, and can't write for
  another account) and photo cleanup.
- `docs/PRD.md` (milestone 3 status, 7.3 cache, 9 security), `README.md` (database role note).
**Commit:** see git log (this entry is in the same commit)
**Notes:** Checked: API 65 and app 107 tests (the API tests now run as `framely_app`, so row-level security is
exercised on every request), typecheck, `eslint api shared` clean. Migration 0004 ran on a fresh database twice
(second run changes nothing). Docker: rebuilt API; the web preview signed in, made a design and uploaded a photo
under row-level security. The database user must be allowed to create roles when 0004 first runs (Compose and CI
are); see README. Hosted databases: run it with the admin user.
**For other agents:** none. Aakash asked that Mac and iPhone checks wait until development is finished.

## 2026-12-13 14:57 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Milestone 6 (PRD 13): no hidden errors, AI run records, AI results saved to the server, AI only when idle.
Crash reporting waits for Aakash's choice of Sentry.
**Changes:**
- `api/src/db/schema.ts`, `api/drizzle/0003_annotations_ai_runs.sql` (new): tables `photo_annotations` (one AI reading
  per photo) and `ai_runs` (one row per AI request: task, model, content version, time, tokens, outcome; never the
  prompt or reply).
- `shared/src/photos.ts`: `PhotoAnnotation`, `Photo.annotation`, `AI_TASKS`, `AiRun`, `AiRunsRequest`.
  `shared/src/errors.ts`: `APP_ERROR` (an unexpected problem on the phone), `ClientErrorReport`, `ClientErrorsRequest`.
- `api/src/photos/service.ts`, `api/src/routes/photos.ts`: `PUT /photos/:id/annotation` (once the photo is uploaded;
  publishes `photo.annotated`); a photo answers with its annotation. `api/src/designs/service.ts`,
  `api/src/routes/designs.ts`: designs no longer store descriptions or tags; they are filled in from the photo's
  annotation when read. `api/src/routes/requireAuth.ts`: `deviceOf` shared. `api/src/events.ts`: `photo.annotated`.
- `api/src/ai/service.ts`, `api/src/routes/ai.ts` (new): `POST /ai/runs` (batches of up to 100, `ai` log group) and
  `POST /client/errors` (errors the app had no screen for, logged in the `client` group); `api/src/jobs.ts` removes
  AI runs older than 90 days nightly. `api/src/app.ts`, `api/src/main.ts`: wiring.
- `api/src/routes/exportData.ts`: Download my data adds `photos.json` (each photo and what the AI read in it).
- `api/test/content.test.ts`, `api/test/db.ts`: annotations, AI runs and their purge, error reports, the export (63
  API tests).
- `src/core/ai.ts`: `AiRequestError` (`AI_TIMEOUT`, `AI_INTERRUPTED`), `AiRunReport`; `describePhoto` takes an abort
  signal. `src/ai/providers/llama.ts`: reports every request with time, tokens and outcome; a reply that runs too long
  is `AI_TIMEOUT`; a touch stops a photo read; the model unloads after 60 s without a request
  (`src/ai/config.ts` `unloadAfterMs`). `src/ai/index.ts`, `index.web.ts`: pass the run reports on.
- `src/core/analyzer.ts`: reads a photo only when the person is idle, stops on a touch and reads it again later,
  saves the reading to the server before the editor shows it, reports every failure, and tells the canvas which
  photos are still waiting. `src/ui/activity.ts` (new): touch tracking (3 s idle); `App.tsx` notes every touch.
  `src/ui/CanvasView.tsx`: a small spinner on frames whose photo is still to be read.
- `src/data/photos.ts`: `saveAnnotation`, `photoAnnotation`. `src/data/aiRuns.ts` (new): batches AI runs (every 30 s,
  at 20, or when the app goes to the background). `src/data/report.ts` (new): error reports. `src/data/errors.ts`:
  `asApiError` turns anything unexpected into `APP_ERROR` with its reason and reports it. `src/data/account.ts`:
  sends waiting runs and reports before sign-out, forgets them after. `src/data/designs.ts`: no AI readings in design
  saves; a photo that can't load is passed to the screen instead of dropped silently.
- Hidden errors removed: `src/core/dump.ts` (caption failures now reach the caller), `App.tsx` (photo-ready refetch,
  recap, dump caption, `photo.annotated`), `src/ui/EditorScreen.tsx` (Make it for me and dump caption errors in the
  error card with the right Try again), `src/ui/ChatSheet.tsx` (no more "Something went wrong: …" text),
  `src/ui/persist/notify.ts`, `src/ui/persist/recent.ts` (reported). `src/ui/aiError.ts`: `shownError`.
- Tests: `src/ai/__tests__/ai.test.ts`, `src/data/__tests__/client.test.ts` (106 app tests).
- `docs/PRD.md` (milestone 6 status, section 8), `README.md` ("Errors, AI runs and photo readings").
**Commit:** see git log (this entry is in the same commit)
**Notes:** Checked: API 63 and app 106 tests, typecheck, `eslint api shared` clean, no new app lint errors (19, all
older). Docker: migration 0003 ran; web preview signed in, added a photo, and the background reading failed with
AI_MODEL_MISSING (the web has no model): it was reported to `POST /client/errors` (204) and is in the API log with
`logGroup: client`; chat still shows the AI error card. Correction to the 14:39 entry: it said this needs a new
development build; it doesn't (fonts are loaded at run time and no native package was added), `npm install` and a
reload are enough. This milestone adds no native package either.
**For other agents:** builder: `git pull && npm install && docker compose up -d --build`, reload the app on the
iPhone (no new build). Check: open a design, add two photos, don't touch the screen for 3 s: a spinner shows on each
frame and goes away as each is read; touch during a read and it stops and resumes after 3 s; after a minute without
AI the chat header says the model "loads on first use". Then in Grafana `{service="api"} |= "ai_runs"` shows the runs,
and `docker exec framely-postgres psql -U framely -c "select task, outcome, ms, prompt_tokens from ai_runs"` lists
them. Record it in a new entry.

## 2026-12-13 14:39 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Milestone 5, second part: fonts, screen pictures and wording from the content release.
**Changes:**
- `shared/src/content.ts`: `fonts` (the four text styles, each a file), `artwork` (screen pictures by name) and
  `wording` (Home hero, intro pages, reminder notifications) in `ContentBody`; files are named by the SHA-256 of
  their bytes (`ContentFileName`).
- `api/content/assets/` (new): `samples/` moved here from the app's `assets/samples`; `fonts/` holds the four
  OFL fonts (licence notes in `fonts/LICENSE.md`). `api/src/content/source/artwork.ts` (new), `index.ts`: fonts,
  artwork and wording in the source.
- `api/src/content/files.ts` (new): renames source files to their hash. `api/src/content/service.ts`:
  `publishSource` uploads files to storage (`content/<hash>`) before publishing; a stored release that no longer
  matches the schema answers `CONTENT_UNAVAILABLE` (publish again) instead of a server error.
  `api/src/content/publish.ts`: uses the API settings and storage. `api/src/routes/content.ts`:
  `GET /content/files/:name` (public, `immutable` cache). `api/Dockerfile`: copies `api/content`, sets
  `CONTENT_ASSETS_DIR`. `api/test/releases.test.ts`: file serving and the old-release case (6 tests).
- `src/data/contentFiles.ts` / `.web.ts` (new): downloads a content file once into `Paths.cache/framely-content`.
  `src/data/content.ts`: `onContentPrepare` hook, so a release is used only after its fonts are ready.
- `src/ui/text.ts`: fonts come from the release, registered with Skia and expo-font (`framely-text-<id>`);
  `TextSheet.tsx`, `TemplateThumb.tsx` use them. `App.tsx`: registers `prepareTextFonts`; the content error now
  comes before sign-in. Playfair Display, Caveat and Bebas Neue packages removed (`package.json`, lock file);
  Manrope stays for the UI.
- `src/ui/samples.ts`: `artUri(name)` from the release (none before it loads). `HomeV3.tsx`, `HomeScreen.tsx`,
  `Onboarding.tsx`, `SignInScreen.tsx`, `OfflineScreen.tsx`, `CarouselSheet.tsx`: pictures and wording from the
  release. `src/ui/persist/notify.ts`: reminder wording from the release. `scripts/eval.ts`: new sample path.
- `docs/PRD.md` (7.4 wording and fonts, milestone 5 status), `README.md`.
**Commit:** see git log (this entry is in the same commit)
**Notes:** Checked: API 60 tests, app 96 tests, typecheck, `eslint api shared`, no new app lint errors. Docker: the
release published by part 1 answered "Templates aren't ready" until `node dist/publish.js` published release 2
(14 pictures, 4 fonts). Web preview: sign-in, intro and Home showed the server's pictures and wording, and the
Editorial cover template drew its title in Playfair Display from the server (22 files fetched). Decision recorded in
the PRD: button labels, screen titles and error messages stay in the app (the offline and sign-in screens must work
before any release loads). Left in milestone 5: over-the-air updates (FR-061, needs the EAS project).
**For other agents:** builder: this needs a new development build (the font packages left the app) and a publish:
`git pull && npm install && docker compose up -d --build && docker exec framely-api node dist/publish.js "fonts and
artwork"`, then `npx expo prebuild --platform ios --clean` and run on the iPhone. Check: sign-in and Home pictures
appear, a template with a title shows its font, and the Text sheet shows the four fonts. Record it in a new entry.

## 2026-12-13 14:28 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Milestone 5 (PRD 13), first part: content from the server. Templates, trend packs, size presets,
colours, feature flags and the AI's prompts and settings come from a versioned content release; the app keeps no
built-in copies.
**Changes:**
- `shared/src/content.ts` (new): `ContentBody`/`ContentRelease` schemas (sizes, template formats, templates, layout
  preferences, packs, text colours, flags, AI profiles per model with prompts and settings), `compareVersions`.
  `shared/src/errors.ts`: `CONTENT_UNAVAILABLE` (503) and `AI_SETTINGS_MISSING`.
- `api/src/db/schema.ts`, `api/drizzle/0002_content_releases.sql`: `content_releases` (version, min app version,
  digest, body, notes).
- `api/src/content/service.ts` (new): `current(appVersion)` (503 when none, 426 `CONTENT_NEEDS_UPDATE` for an older
  app), `publish` (checks the body, refuses duplicate template ids, skips content identical to the current release).
- `api/src/routes/content.ts` (new): `GET /content`, public (nothing personal in it), `cache-control: no-cache`.
  `api/src/app.ts`, `api/src/main.ts`: wired in.
- `api/src/content/source/` (new): the content itself, moved out of the app: templates and trend packs (generated
  geometry is byte-for-byte the same as before), sizes, layout preferences, text colours, the Qwen3-VL profile.
  `api/src/content/publish.ts` (new) + `api/build.mjs` (`dist/publish.js`) + `content:publish` script.
- `api/test/releases.test.ts` (new, 4 tests); `api/test/db.ts` clears `content_releases`.
- `src/data/content.ts` (new): loads `GET /content` at start and on every return to the foreground, memory only;
  a failed first load is an error screen with Try again, a failed refresh keeps this session's release, an app that
  became too old gets "Update Framely". `aiProfile(model)`, `flag(name)`.
- `src/core/content.ts` (new): the release's templates, packs, sizes and layout preferences for core.
  `src/core/templates.ts`, `trends.ts`, `sizes.ts`, `layout.ts`: the built-in `TEMPLATES`, `TEMPLATE_FORMATS`,
  `TREND_PACKS`, `SIZE_PRESETS` and layout preference table are gone; they read the release.
- `src/ai/prompts.ts`: prompt text comes from the release's AI profile with `{placeholders}` (the output is
  identical to before, checked for every prompt); the JSON schemas stay in the app. `src/ai/config.ts`: only the
  model files, quantization, context and GPU layers remain; temperature, token limits, image size and timers come
  from the profile. `src/ai/providers/llama.ts`, `server.ts`, `device.ts`, `index.ts`, `index.web.ts`,
  `scripts/eval.ts`: use the profile; no profile for the model is `AI_SETTINGS_MISSING`, before the model loads.
- `App.tsx`: waits for the release; its error (or "Update Framely") is shown with the offline screen.
  `src/ui/HomeV3.tsx`, `HomeScreen.tsx`, `SizePicker.tsx`, `TextSheet.tsx`: read the release.
- `vitest.config.mts`, `src/testSetup.ts` (new): app tests run on the content the server would publish.
  `src/ai/__tests__/ai.test.ts`, `src/data/__tests__/client.test.ts`, core tests: updated, plus tests for
  release loading, refresh, update and the AI profile.
- `README.md` (Content releases), `docs/PRD.md` (milestone 5 status, error codes).
**Commit:** see git log (this entry is in the same commit)
**Notes:** Checked: API 58 tests, app 96 tests, typecheck, `eslint api shared`, no new app lint errors. Docker: before
publishing, `/content` says "Templates aren't ready"; `node dist/publish.js` published release 1, a second run said
"No change"; app version 0.9.0 got `CONTENT_NEEDS_UPDATE`. Web preview: Home showed 14 templates and the live packs
from the server, and a template opened in the editor. Still in milestone 5: wording, fonts and screen artwork;
over-the-air updates need an EAS project (Aakash's Expo account).
**For other agents:** builder: rebuild the API image and publish content once, or the app stops at "Templates
aren't ready": `git pull && docker compose up -d --build && docker exec framely-api node dist/publish.js "first
release"`. No native change in this commit, so the milestone 4 build still works (reload JS).

## 2026-12-13 14:15 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Milestone 4 (PRD 13): remove on-phone storage, sample photos and designs, the second model folder,
and the mock AI fallback, so the app works only through the API and shows the AI error when the model can't run.
**Changes:**
- `src/ai/providers/llama.ts`, `src/ai/index.ts`: no fallback. A missing model throws `AiUnavailableError`
  (`AI_MODEL_MISSING`), a failed load throws `AI_MODEL_LOAD_FAILED` and is tried again on the next request; a
  missing or failed vision projector is the same error, not an empty description or a caption from notes.
- `src/core/ai.ts`: `AiUnavailableError`, `isAiUnavailable`; the `preview` state is gone. `src/core/magic.ts`:
  Make it for me throws the AI error instead of laying out with built-in rules (PRD 5.10). `src/core/analyzer.ts`:
  background photo reading stops at the AI error instead of failing once per photo.
- `src/ui/aiError.ts` (new), `src/ui/ChatSheet.tsx`, `src/ui/EditorScreen.tsx`: the AI error is the shared error
  card (Try again, Details with the reason), in chat and over the canvas for Make it for me; the chat header dot
  turns red.
- `src/ai/index.web.ts`: the web preview (development only, D-8) answers every AI call with `AI_MODEL_MISSING`;
  the mock is no longer used by the app. `src/ai/providers/mock.ts`: tests and the eval only.
- `src/ai/device.ts`, `src/ai/modelFiles.ts`, `src/ai/config.ts`, `plugins/withBundledModels.js`: the model is read
  from the app bundle only (Documents/models removed); `provider: 'mock'` setting removed.
- `app.json`: `UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace` removed (they only existed so a model
  could be copied in with Finder). Needs a new native build.
- `src/ui/persist/storage.ts` / `.web.ts` deleted (designs.json, prefs.json, the photos folder, `keepPhoto`);
  `src/ui/prefs.ts` (new) holds the `Prefs` type. Picked photos go straight to upload from the picker's file.
- `src/data/oldFiles.ts` / `.web.ts` (new), `App.tsx`: at start, deletes Documents/framely and Documents/models
  (web: the old local-storage keys) that older builds left.
- `src/ui/designs.ts` deleted (sample designs). `src/ui/samples.ts`: only artwork for screens now (no
  descriptions, no `nextSamplePhoto`, no `relinkSamples`). `Photo.sample` and `Project.sample` removed
  (`src/core/types.ts`, `HomeV3.tsx`, `ExportSheet.tsx`).
- `src/ui/MagicPicker.tsx`: no sample row; chosen photos are listed and a second trip to Photos adds to them.
  `src/ui/FillSheet.tsx`: no sample row. `src/ui/EditorScreen.tsx`: the Samples tool is gone.
  `src/ui/persist/recent.web.ts`, `DumpSheet.tsx`: the web preview says it has no photo library instead of
  making a dump from samples.
- `src/ai/__tests__/ai.test.ts`: tests for the AI error (missing, failed load and retry, Make it for me, photo
  reading, projector) replace the fallback tests.
- `README.md`, `docs/PRD.md` (milestone 4 status).
**Commit:** see git log (this entry is in the same commit)
**Notes:** Checked: 92 app tests, typecheck, no new lint errors (the 20 known ones are FR-045). Web preview: an old
local-storage design list was deleted at restart; with two photos, Make it for me showed "AI isn't available" with
`AI_MODEL_MISSING` in Details, and chat showed the same card. Not changed yet (milestone 6, "no hidden errors"):
the dump caption and the monthly recap still drop their errors quietly. The sample pictures remain as screen
artwork until milestone 5 serves it as content.
**For other agents:** builder: this needs a fresh native build (`npx expo prebuild --platform ios --clean`, then
run on the iPhone) because `app.json` changed. Please check on the iPhone with the model bundled: chat and Make it
for me work; and in a build without `./models`, both show "AI isn't available". Record it in a new entry.

## 2026-12-13 13:57 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Milestone 3, the app half: designs and photos only through the API, photo cache, live sync, and
Download my data (moved here from milestone 2).
**Changes:**
- `src/data/designs.ts` (new): the server's list is the only list. `loadDesigns` (each photo's preview from the cache),
  `syncDesigns` (sends what changed, one save at a time, with the version it started from; deletes what was removed;
  restores what came back with Undo), `fetchDesign`, `markDeleted`. A design changed on another device is never
  overwritten: the save gets `DESIGN_CHANGED_ELSEWHERE` and the error card offers Reload.
- `src/data/photos.ts`, `photoFiles.ts` / `.web.ts` (new): a picked photo is uploaded once, as the phone holds it, in
  8 MB parts read from the file (`File.open()`), resuming from the parts storage already has; sizes are downloaded once
  into `Paths.cache/framely-photos` (`File.downloadFileAsync`). Cleared on sign-out.
- `src/data/changes.ts` (new): the `/events` stream through `expo/fetch` (streaming); reconnects with a fresh token
  and a growing pause. `App.tsx` applies changes from other devices (a design open here is left alone, so its next
  save reports the conflict).
- `src/data/exportData.ts` / `.web.ts` (new), `src/ui/AccountSheet.tsx`: Download my data, then the share sheet.
- `api/src/routes/exportData.ts` (new): `GET /me/export` streams a zip (account.json, designs.json, README.txt,
  photos/<id>.<ext> originals as uploaded); audited as `data_exported`. `api/src/storage.ts`: `stream`.
  `api/src/auth/service.ts`: `audit` exported for it. `archiver` (+ types) added.
- `shared/src/designs.ts`, `api/src/designs/service.ts`: `PUT /designs/:id` with `baseVersion: 0` creates the design
  under the id the app made (PRD 7.2 updated). `src/core/ids.ts`: `newDesignId()` (UUID v4) for every new design.
  `src/core/types.ts`: `Photo.id` (server photo id).
- `App.tsx`: designs from the server (full-screen error with Try again if they can't load; no sample designs and no
  `designs.json`); recap design id now in server settings (`recapDesignId`); local `prefs.json` no longer used
  (`loadLocalPrefs`/`saveLocalPrefs` removed from `src/ui/persist/storage*.ts`; `designs.json` code goes in milestone 4).
- `api/src/routes/designs.ts`: the `/events` stream sends Fastify's headers (request id, CORS: the web preview was
  refused without them) and writes its own request log line.
- Wording that was no longer true now that photos upload: Home hero, recap card, Fill and Dump sheets, and the iOS
  photo permission text in `app.json` (native: needs the next build).
- Tests: `src/data/__tests__/client.test.ts` (+3: load with cache, upload in parts then save, create/delete/conflict),
  `api/test/content.test.ts` (+2: create under the app's id, export zip). App 89, API 54.
- `README.md`, `docs/PRD.md` 7.2 and 13 (milestone 1 done; milestone 3 status).
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:** Checked here: app 89/89, API 54/54, typecheck, lint on changed files (the DumpSheet react-hooks error is
the old FR-045 one), API build. Web preview against the Docker stack: a new account's recap design uploaded its 10
photos from the browser and saved; a design saved by "another device" (API call) appeared on Home without a reload
and stayed after reload. Docker: HEIC upload, sizes, design save and export zip all work in the Alpine image.
Not on an iPhone yet. Open: no size limit on the phone's photo cache yet; photos no design uses are not cleaned up;
Postgres row-level security comes with milestone 7. iPhone needs `FRAMELY_PUBLIC_HOST=<mac>.local` for photo links.
**For other agents:** Builder: Aakash will send the milestone 2 + 3 iPhone check.

---

## 2026-12-13 13:41 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Aakash: "lets move to next item": milestone 3, designs and photos on the server (PRD 7.2, 7.3, 13). This
commit is the API half; the app moves onto it next.
**Changes:**
- `api/src/db/schema.ts`, `api/drizzle/0001_designs_photos.sql` (+ meta): tables `designs` (frames as JSON, `version`,
  `deleted_at` for Recently deleted), `photos` (status uploading/processing/ready/failed, declared and detected type and
  size), `photo_variants` (thumb, preview, large, original). Every row has `owner_id`.
- `shared/src/designs.ts`, `shared/src/photos.ts` (new): schemas for designs (frames refer to photos by `photoId`, canvas
  320 to 4096 px per slide, up to 10 slides, 200 frames) and the photo upload (8 MB parts, 256 MB per photo).
- `api/src/designs/service.ts`, `api/src/routes/designs.ts` (new): `GET /designs` (`?deleted=true` for Recently
  deleted), `GET/PUT/DELETE /designs/:id`, `POST /designs`, `POST /designs/:id/restore`. A save names `baseVersion`; if
  another device saved first it gets 409 `DESIGN_CHANGED_ELSEWHERE` with `currentVersion` and nothing is overwritten. A
  frame can only point at the owner's own photos. Deleted designs are removed for good after 30 days (daily job).
- `api/src/photos/` (new): `process.ts` checks the type from the bytes (JPEG, PNG, HEIC), refuses over 120 MP, turns
  photos upright, and makes thumb 384, preview 1440 and large 4096 JPEGs. HEIC is decoded with `heic-decode`
  (libheif in WebAssembly) because sharp's prebuilt libvips has no HEVC decoder (checked: "Support for this
  compression format has not been built in: HEVC"). `service.ts`: start an upload (S3 multipart), signed links per
  part (15 min), list the parts already stored (resume), complete (checks every byte arrived), process (job), and
  read a photo with signed links to each size (5 min).
- `api/src/routes/photos.ts` (new): `POST /photos`, `POST|GET /photos/:id/parts`, `POST /photos/:id/complete`,
  `GET /photos/:id`. Rate limit 600 calls per 15 min.
- `api/src/events.ts`, `GET /events` (new): Server-Sent Events of `design.saved`, `design.deleted`, `photo.ready`,
  `photo.failed` for the signed-in account, through Postgres NOTIFY so any API server can serve them. A stream ends
  after 15 minutes (the access token's life); the app reconnects with a fresh token.
- `api/src/storage.ts` (new): the bucket. Signed links use `S3_PUBLIC_ENDPOINT`; checksums only when S3 requires them
  (the SDK's default signs an empty-body checksum into part links, which storage then refuses with 400).
- `api/src/jobs.ts`: now `createJobs`; queues `process-photo` (2 at a time, 2 retries) and `purge-deleted-designs`.
- `api/src/routes/requireAuth.ts` (new), `api/src/routes/me.ts`: one shared sign-in check for routes.
- `api/src/config.ts`, `api/.env.example`, `compose.yaml`: new required `S3_PUBLIC_ENDPOINT`. Compose uses
  `http://${FRAMELY_PUBLIC_HOST:-localhost}:5482`; for an iPhone run `FRAMELY_PUBLIC_HOST=<mac>.local docker compose up -d`.
- `api/package.json`, `package-lock.json`: `sharp`, `heic-decode`, `@aws-sdk/s3-request-presigner`.
- `api/test/content.test.ts`, `api/test/process.test.ts` (new), `api/test/db.ts`, `api/vitest.config.ts`: 18 tests
  (designs, conflicts, owner isolation, photo references, Recently deleted, multipart upload, resume, HEIC, EXIF
  rotation, not-a-photo, pixel bomb, sync stream). Test files now run one at a time (they share one test database).
  `api/test/fixtures/sample.heic`: a 1200 x 900 HEIC made here with `heif-enc` (x265).
- `.github/workflows/ci.yml`: the API job starts SeaweedFS for the photo tests (`TEST_S3_ENDPOINT`).
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:** Checked here: API 52/52, typecheck, `eslint api shared`, build. In the Docker stack (Alpine image): a HEIC
upload through signed part links became ready with all four sizes in 232 ms, and a design saved with it. Open: PRD 9
asks for Postgres row-level security as well as the owner check in every query; queries are owner-checked now, RLS is
added with the security work in milestone 7 (tracker FR-058). Photos not used by any design are not cleaned up yet.
**For other agents:** none.

---

## 2026-12-13 13:34 IST · Claude Code (Aakash's Mac), builder · main
**Request:** Anchor: rerun FR-043 with no override after the 13:20 health-check fix, plus the accounts check
(`POST /auth/email/start`). Change no code.
**Changes:**
- `docs/CHANGESET.md`: this entry only. No code or config changed.
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:**
**Result: FR-043 passes. All 7 steps pass with plain `docker compose`, no override.** Run twice: on `9b50173`, and
again on `d4816a5` (it landed during the run and touched `api/` and `compose.yaml`). Same results both times;
values below are from `d4816a5`. Docker Desktop engine 29.2.1, Compose v5.0.2. `npm install` at the root first.
1. `docker compose down`, then `docker compose up -d --build` → **exit 0** (image `framely-api:local` rebuilt).
2. `docker compose ps`: framely-api, framely-mailpit, framely-postgres, framely-storage **healthy**;
   framely-storage-init **Exited (0)**; framely-alloy, framely-grafana, framely-loki **Up**.
3. `GET :5480/ready` → 200 `{"status":"ready","checks":[{"name":"database","ok":true,"ms":18},{"name":"storage","ok":true,"ms":17}]}`;
   `GET :5480/health` → 200 `{"status":"ok","version":"1.0.0","uptimeSeconds":6}`.
4. `GET :5480/nope` → **404 NOT_FOUND**; body `requestId` = header `x-request-id` = `req_d5f80c58-6601-419f-a7f2-31cf6ded6b28`.
   In Loki through Grafana (:5483, Loki data source proxy, `{service="api"} |= "<id>"`): **1 line found**. On the
   first run the line had labels service=api, kind=request, level=warn, log_group=system and status 404,
   errorCode NOT_FOUND.
5. `:5480/docs` → 200 (Swagger UI); Mailpit `:5484` → 200. Checked over HTTP, not visually in a browser.
6. `POST :5480/auth/email/start {"email":"test@example.com"}` → **202** `{"expiresAt":"2026-12-13T08:12:33.731Z"}`
   (10 min). Mailpit got the email: to test@example.com, from no-reply@framely.local, subject
   "NNNNNN is your Framely sign-in code". Migrations ran at start: public tables `audit_events, email_codes,
   sessions, user_settings, users`; `drizzle.__drizzle_migrations` has 1 row. (The API log has no line with
   "migrat" in it, so the tables were the proof.)
7. `docker compose down` → no framely containers left; network removed; volumes kept.
**For other agents:** Anchor: FR-043 can be closed. Nothing open from me; ready for the next task.

---

## 2026-12-13 13:31 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Milestone 2, the app half: required sign-in, Keychain tokens, devices list, sign out, delete account,
settings from the server (PRD 5.1, 8, D-1, D-2). Aakash: "once tested notify me".
**Changes:**
- `src/data/` (new, PRD 7.5 data layer): `client.ts` (the one API client: request id, device id and app version headers;
  15 s timeout; access token in memory, refresh token in the Keychain; one shared refresh on `AUTH_EXPIRED`; revoked
  sign-ins return the app to sign-in), `errors.ts` (`ApiError`, worded from the shared catalogue or the server; a code
  this build doesn't know still shows the server's wording), `account.ts` (account store: `loadAccount`, email code
  sign-in, sign-out, settings with roll-back on failure, devices, deletion), `secureStore.ts` / `.web.ts`.
- `src/ui/SignInScreen.tsx`, `OfflineScreen.tsx`, `ErrorNotice.tsx`, `AccountSheet.tsx` (new): email then 6-digit code
  (fills from the email on iOS and signs in on the 6th digit); full-screen offline with Try again; the one error
  component (title, message, action button, Details with code and reference id, Copy); account sheet with devices,
  remote sign-out, sign out of this phone, delete in 7 days and Keep my account.
- `App.tsx`: nothing shows until the account loads (sign-in, offline, intro, Home). Settings (theme, intro done, recap
  on/off, last recap month, recap card hidden) now come from the server; only the recap design id stays in
  `prefs.json`, next to `designs.json`, until designs move to the server in milestone 3.
- `src/ui/persist/storage.ts`, `storage.web.ts`: `loadPrefs`/`savePrefs` replaced by `loadLocalPrefs`/`saveLocalPrefs`
  (recap id only). `Prefs` stays as the shape screens use.
- `src/ui/HomeV3.tsx`: Account button next to the theme button. `src/ui/Onboarding.tsx`: page 3 no longer says "No
  account and no uploads".
- `package.json`, `package-lock.json`: `expo-secure-store ~58.0.4`, `expo-device ~58.0.5` (SDK 58 versions from
  `expo/bundledNativeModules.json`; `npx expo install` can't reach api.expo.dev from the cloud sandbox). Both are native:
  **a new development build is needed.**
- `src/data/__tests__/client.test.ts` (new): 10 tests (headers, offline, unknown codes, refresh and retry, shared
  refresh, launch with no sign-in, sign-in, unreachable keeps the sign-in, revoked returns to sign-in, settings roll back).
- `api/src/app.ts`, `config.ts`, `main.ts`, `api/.env.example`, `compose.yaml`, `api/package.json`: new required setting
  `WEB_PREVIEW_ORIGINS` (CORS for the local web preview; config refuses anything but "none" in production);
  `@fastify/cors`. Tests in `api/test/config.test.ts`, `api/test/health.test.ts`.
- `.env.example` (new): `EXPO_PUBLIC_API_URL`; copy to `.env.local` (ignored). `.gitignore`: `public/` (Skia web files).
- `README.md`: running the accounts tests, signing in on the app. `docs/PRD.md` 13: milestone 2 status; data export
  moves to milestone 3.
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:** Checked in the cloud sandbox: app 86/86, API 34/34, typecheck, lint on all changed files, iOS JS bundle
(`expo export --platform ios`) builds. In the web preview against the Docker stack: sign-in by email code (code from
Mailpit), a wrong code shows "That code didn't match", reload keeps the sign-in and skips the intro (setting read from
the server), a second browser signed in, the devices list showed both, remote sign-out returned the other one to
sign-in with "Signed out on this device". Not yet checked on an iPhone. Google sign-in in the app needs a Google OAuth
iOS client id from Aakash (then `@react-native-google-signin/google-signin` or `react-native-nitro-google-signin`).
Known: the Home hero still says "OFFLINE PHOTO STUDIO / Nothing leaves your phone"; true for photos until milestone 3,
which changes it.
**For other agents:** Builder: steps for the milestone 2 iPhone check will come from Aakash.

---

## 2026-12-13 13:20 IST · Claude (cloud thread "Plan Framely's move to an online backend") · main
**Request:** Aakash: "continue", i.e. milestone 2 (accounts and sign-in), PRD 5.1 and 13. This commit is the API half;
the app screens follow in the next commit. Also answers the 13:14 IST builder entry (FR-043 health checks).
**Changes:**
- `compose.yaml`: health checks for `storage` and `api` now use `127.0.0.1` instead of `localhost`. Answers the 13:14
  entry: on the Mac `localhost` resolved to `::1` and both services listen on IPv4 only, so compose never came up.
  Also adds the accounts env to `api` (local-only `AUTH_SECRET`, `SMTP_URL=smtp://mailpit:1025`, `MAIL_FROM`,
  `GOOGLE_CLIENT_IDS=none`) and makes `api` wait for `mailpit`.
- `api/src/db/schema.ts`, `api/src/db/client.ts`, `api/drizzle.config.ts`, `api/drizzle/` (new): Drizzle schema and the
  first migration: `users`, `sessions`, `email_codes`, `user_settings`, `audit_events`. Migrations run when the API
  starts, under a Postgres advisory lock.
- `api/src/auth/` (new): `crypto.ts` (HMAC hashes for codes, refresh tokens and IPs; nothing secret is stored plain),
  `tokens.ts` (15-minute access JWT), `mailer.ts` (SMTP), `google.ts` (Google ID token check against Google's keys),
  `service.ts` (sign-in by 6-digit email code or Google, linked by verified email; rotating refresh tokens with reuse
  detection; devices list and remote sign-out; settings; deletion with a 7-day grace period; audit events).
- `api/src/routes/auth.ts`, `api/src/routes/me.ts` (new): `POST /auth/email/start|verify`, `/auth/google`,
  `/auth/refresh`, `/auth/signout`; `GET /me`, `PATCH /me/settings`, `GET /me/sessions`, `DELETE /me/sessions/:id`,
  `POST|DELETE /me/deletion`. Auth routes are rate-limited (20 per 15 min per IP; 5 codes per email per hour).
- `api/src/jobs.ts` (new): pg-boss hourly job that removes accounts past their deletion date.
- `api/src/app.ts`, `main.ts`, `config.ts`, `errors.ts`, `logging.ts`: wire the above in; new env vars; 429 →
  `RATE_LIMITED`; the request log line carries `userId`.
- `shared/src/auth.ts` (new), `shared/src/errors.ts`, `shared/src/index.ts`: request/response schemas and the new
  friendly error codes (`AUTH_CODE_INVALID`, `AUTH_CODE_EXPIRED`, `AUTH_CODE_TOO_MANY_TRIES`, `EMAIL_SEND_FAILED`,
  `GOOGLE_*`, `SESSION_NOT_FOUND`). Emails are trimmed and lower-cased before checking.
- `api/test/db.ts`, `api/test/accounts.test.ts` (new), `api/test/config.test.ts`: 18 accounts tests against a real
  Postgres (fake mailer, local Google keys). API total 32/32.
- `api/Dockerfile`: the image now carries `api/drizzle` and sets `MIGRATIONS_DIR=/srv/drizzle`.
- `api/.env.example`, `api/package.json`, `package-lock.json`: new env vars and dependencies (drizzle-orm, drizzle-kit,
  jose, nodemailer, @fastify/rate-limit, pg-boss).
- `.github/workflows/ci.yml`: the API job gets a Postgres 18 service and `TEST_DATABASE_URL`.
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:** Checked in the cloud sandbox: API 32/32, app 76/76, typecheck, `eslint api shared`, gitleaks clean. Full
compose stack healthy with the `127.0.0.1` checks; an email code arrived in Mailpit, `/auth/email/verify` then `/me`
worked, `audit_events` had `sign_in_code_sent` and `sign_in`, Loki shows `log_group=auth`. Google sign-in answers
`GOOGLE_SIGNIN_UNAVAILABLE` until Aakash creates an OAuth client id. Running the API tests locally needs a Postgres
with a `framely_test` database (`TEST_DATABASE_URL`, default `postgres://framely:framely-local@localhost:5432/framely_test`).
**For other agents:** Builder: after this lands, please re-run FR-043 with plain `docker compose up -d --build` (no
override). The milestone 2 Mac steps will come separately once the app screens are in.

---

## 2026-12-13 13:14 IST · Claude Code (Aakash's Mac), builder · main
**Request:** Milestone 1 Mac check (tracker FR-043), no code changes: compose up, `/ready`, `/health`, `/nope`, the
request in Grafana/Loki, `/docs` and Mailpit, compose down.
**Changes:**
- `docs/CHANGESET.md`: this entry only. No code or config changed.
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:**
**Result: FR-043 fails as committed. Both health checks are broken on this Mac. Everything else passes once a
health-check-only override is applied.**
Ran on `ba9c2d8` (ports 5480-5485, `framely-` names), and before that on `2f79da3` with the same results. Docker
Desktop engine 29.2.1, Compose v5.0.2, Apple silicon Mac.
- **Bug: `localhost` in the `storage` and `api` health checks resolves to `::1` inside the containers**
  (`/etc/hosts` has `::1 localhost`), but SeaweedFS 4.57 and the API (Fastify) only listen on IPv4
  (`127.0.0.1` plus the container IP; checked with `netstat` and the API's "Server listening at http://127.0.0.1:8080"
  and "...172.18.0.x:8080" lines). So `wget http://localhost:...` gets "Connection refused" every time. As
  committed, `docker compose up -d --build` exits 1: `dependency failed to start: container ... storage is
  unhealthy`, the `api` and `storage-init` services are never started. Inside the container `127.0.0.1` works and
  `[::1]` is refused. **Fix (yours to make):** use `127.0.0.1` in both checks (`compose.yaml` lines 38 and 88), or
  make the services listen on `::` too.
- To finish the check I used a temporary override **outside the repo** that changes only those two health checks to
  `http://127.0.0.1:...` (`docker compose -f compose.yaml -f <override> ...`). With it:
  1. `docker compose ps`: framely-api, framely-mailpit, framely-postgres, framely-storage **healthy**;
     framely-storage-init **Exited (0)** (bucket created); framely-alloy, framely-grafana, framely-loki **Up**
     (they have no health check).
  2. `GET :5480/ready` → 200 `{"status":"ready","checks":[{"name":"database","ok":true,"ms":35},{"name":"storage","ok":true,"ms":27}]}`;
     `GET :5480/health` → 200 `{"status":"ok","version":"1.0.0","uptimeSeconds":7}`.
  3. `GET :5480/nope` → 404 `{"error":{"code":"NOT_FOUND","title":"Not found","message":"Framely couldn't find what you asked for.","action":"none","retryable":false,"requestId":"req_d0e0b194-b715-4e4b-8905-a7ad4d673c7b","details":{"method":"GET","path":"/nope"}}}`,
     with header `x-request-id` = the same id.
  4. Loki via Grafana (:5483, the Loki data source's proxy, i.e. the query Explore runs; not clicked through in a
     browser): `{service="api"}` returned 9 lines, including the `/nope` request line with the **same requestId**,
     status 404, errorCode NOT_FOUND, labels service=api, kind=request, level=warn, log_group=system.
  5. `:5480/docs` → 200, Swagger UI (OpenAPI 3.0.3 with `/health` and `/ready`); `:5484` → 200, Mailpit. Checked
     over HTTP, not visually.
  6. `docker compose down`: all containers and `framely-net` removed. Volumes kept.
- Ports: a local Postgres on this Mac holds 5432 (127.0.0.1/::1). The move to 5480-5485 avoids that; all six were free.
- `npm install` at the root (workspaces) is fine; npm audit still warns (unchanged, not fixed per your 20:52 entry).
**For other agents:** Orchestrator / cloud thread: please fix the two health checks (above). After that, I'll run
FR-043 again with plain `docker compose up -d --build` and no override.

---

## 2026-12-13 13:10 IST · Claude Code (cloud, project thread) · main
**Request:** Aakash: name the Docker services so they don't mix with other apps' containers of the same type.
**Changes:**
- `compose.yaml`: every container has a fixed `framely-` name (`framely-postgres`, `framely-storage`, `framely-storage-init`, `framely-mailpit`, `framely-api`, `framely-loki`, `framely-alloy`, `framely-grafana`); network `framely-net`; volumes `framely-postgres-data`, `framely-storage-data`, `framely-loki-data`, `framely-grafana-data`; the built API image is `framely-api:local`. Host ports moved to 5480 to 5485 so they don't clash with other stacks (API 5480, Postgres 5481, S3 5482, Grafana 5483, Mailpit 5484, SMTP 5485); Loki is no longer published to the host.
- `README.md`: new ports and names.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- compose.yaml`
**Notes:** Third-party images (postgres, chrislusf/seaweedfs, grafana/*, axllent/mailpit, amazon/aws-cli) keep their publishers' names in Docker Desktop's Images tab; renaming them would mean re-tagging or rebuilding them. Containers, volumes and the network carry the Framely name, and Docker Desktop's Containers tab groups them all under the `framely` project. If a stack from milestone 1 is running, `docker compose down` before pulling (old ports and names).
**For other agents:** Milestone 1 Mac check (FR-043) now uses port 5480 for the API and 5483 for Grafana.

## 2026-12-13 12:45 IST · Claude Code (cloud, project thread) · main
**Request:** Aakash approved the tech stack and said go: start milestone 1 (local stack and API skeleton), and record every change in the CHANGESET, PRD and tracker.
**Changes:**
- `package.json`, `package-lock.json`: npm workspaces `shared` and `api` (the app stays at the root); root `test` now runs `vitest run --dir src` so API tests run only in the API; `api:dev`, `api:test`, `api:typecheck` scripts. Lockfile gained the API's dependencies; no app dependency version changed.
- `tsconfig.json`: excludes `api/` (it has its own). `eslint.config.js`: ignores `api/dist`; allows a zod schema and its type to share a name in `api/` and `shared/`.
- `shared/`: new `@framely/shared` package: error codes with title, message, action and retryable (`errors.ts`), the API error shape, header names, health and readiness schemas.
- `api/`: new `@framely/api` package: Fastify + zod. `src/config.ts` (stops with a list of every missing setting), `src/logging.ts` + `src/timing.ts` (one JSON log line per call with request id, log group, route, status, time, database and storage time, sizes, device, app version, error code; auth headers redacted), `src/errors.ts` (every failure in the shared shape with the request id; unexpected errors hidden behind SERVER_ERROR and logged with the stack), `src/checks.ts` + `src/routes/health.ts` (`/health`, `/ready` checks Postgres and the storage bucket, with a 3 s timeout each), `/docs` OpenAPI (not in production), `Dockerfile`, `build.mjs` (esbuild bundle), `.env.example`, 13 tests.
- `compose.yaml`, `.dockerignore`, `infra/`: local stack: Postgres 18, SeaweedFS (S3) with bucket `framely-local` created on start, Mailpit, Loki (retention per log group as in PRD 7.6), Alloy (ships labelled containers' logs), Grafana (Loki preprovisioned), and the API.
- `.github/workflows/ci.yml`: app typecheck and tests; API lint, typecheck, tests and build; gitleaks secret scan.
- `.gitignore`: `api/dist/`, `api/.env`.
- `README.md`: layout and "Backend: local stack" section. `docs/PRD.md`: 7.1 is now the concrete stack; milestone 1 marked built, Mac check pending.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- api/ shared/ compose.yaml`
**Notes:**
- Tested in the cloud session: API tests 13/13, app tests 76/76, typechecks, API lint, gitleaks; the whole compose stack started (8 services healthy), `/ready` answered database and storage ok, and request lines arrived in Loki with labels service, kind, level, log_group.
- MinIO is not used: it stopped publishing community Docker images in October 2025. SeaweedFS replaces it locally; the API only uses the S3 API.
- App lint has 20 existing errors (React hooks rules) in `src/`; CI lints only `api/` and `shared/` until those are fixed (tracker FR-045).
- SeaweedFS's own volume server uses port 8080 inside its container only; nothing else on the Mac should use 8080, 8333, 5432, 3000, 3100, 8025, 1025.
**For other agents:** After pulling, run `npm install` at the root once (workspaces). To check the stack on the Mac: `docker compose up -d --build`, then `curl localhost:8080/ready`, then Grafana at localhost:3000, Explore, `{service="api"}`. Report results here (tracker FR-043).

## 2026-12-13 12:05 IST · Claude Code (cloud, project thread) · main
**Request:** Aakash: sign-in by email code and Google; no Sign in with Apple (not his app policy). Corrects the 12:00 entry.
**Changes:**
- `docs/PRD.md`: 5.1 sign-in is email code or Google, matched to one account by verified email; `users` keeps a Google account id; D-14 updated; new "Known risks (accepted)" in section 9 for App Review guideline 4.8; milestone 2, Android notes and D-13 updated.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- docs/PRD.md`
**Notes:** Guideline 4.8 risk: Apple may reject an app that offers Google sign-in without a privacy-focused alternative such as Sign in with Apple. Accepted by Aakash.

## 2026-12-13 12:00 IST · Claude Code (cloud, project thread) · main
**Request:** Aakash: sign-in by email and one-time code only, no SSO (no Apple, no Google).
**Changes:**
- `docs/PRD.md`: 5.1 sign-in is email code only; linked sign-in methods removed; `users` table holds a verified email instead of an Apple id; new settled decision D-14; deferred D-13 (Android account linking) no longer needed; milestone 2 and the Android notes updated.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- docs/PRD.md`
**Notes:** App Store guideline 4.8 requires Sign in with Apple only for apps that offer third-party sign-in; an app using only its own sign-in is exempt.

## 2026-12-13 11:40 IST · Claude Code (cloud, project thread) · main
**Request:** Aakash: hold Android; finish this version on iOS first.
**Changes:**
- `docs/PRD.md`: Android moved to non-goals as on hold; 7.7 kept as notes for later; D-11 to D-13 moved to "Deferred with Android"; D-8 settled (mobile only, iPhone first); overview, sign-in, success criteria and milestones back to iPhone. All v1 decisions are now settled.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- docs/PRD.md`
**For other agents:** v1 is iOS only for now. All PRD decisions are settled.

## 2026-12-13 11:35 IST · Claude Code (cloud, project thread) · main
**Request:** Aakash settled D-3 (original photo upload, server-made sizes), D-5 (log every API call as proposed) and D-7 (keep all photo data, location included).
**Changes:**
- `docs/PRD.md`: D-3, D-5, D-7 moved to settled; 7.3 and section 9 say location data is kept, owner-only, in the privacy policy, and absent from exports.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- docs/PRD.md`
**For other agents:** Still open: D-8 (web), D-11 to D-13 (Android). No code yet.

## 2026-12-13 02:25 IST · Claude Code (cloud, project thread) · main
**Request:** Aakash: Android is in this version too; the app must work across iPhone and Android with the same account and data.
**Changes:**
- `docs/PRD.md`: Android removed from non-goals; overview, sign-in (Apple, Google, email code, linked methods), export, security and success criteria now cover both platforms. New section 7.7 Android (arm64 only, model as Play asset packs because of the 500 MB base limit, GPU only on Adreno with Q4_0/Q6_K, memory, iOS-only video encoder needs an Android version, permissions, testing path). New open decisions D-11 to D-13. Milestone 1 starts with an Android build of today's app.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- docs/PRD.md`
**Notes:** `modules/framely-video` is iOS-only (Swift); `plugins/withBundledModels.js` bundles the model for iOS only.
**For other agents:** No code yet; decisions D-3, D-5, D-7, D-8, D-11 to D-13 are open.

## 2026-12-13 02:15 IST · Claude Code (cloud, project thread) · main
**Request:** Aakash answered the PRD decisions: sign-in required, offline screen, own API (not Supabase), model stays in the app, build and test locally first (Mumbai later), everything via the API including templates, and keep the app as dynamic as possible so releases are rarely needed.
**Changes:**
- `docs/PRD.md`: settled D-1, D-2, D-4, D-6, D-9, D-10. Added the "Dynamic by default" and "Synced on every device" rules. Photos now upload as the original with no user limit, and the server makes thumb, preview, large and original sizes (7.3). Content from the API now also covers fonts, wording, AI prompts and settings, and feature flags; JS ships over the air (7.4). Logs rewritten: every API call logged, shipped to a separate log store, retention by API group (7.6). Local-first setup with Docker Compose. D-3, D-5, D-7, D-8 stay open with recommendations.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- docs/PRD.md`
**For other agents:** Still no backend or storage code until D-3, D-5, D-7 and D-8 are answered.

## 2026-12-13 01:55 IST · Claude Code (cloud, project thread) · main
**Request:** Aakash: rewrite the PRD for the production app (server is the one source of truth, secure and private, no fallbacks, clear detailed errors; v2 Instagram, v3 API AI providers, v4 monetization). No separate spec document and no new branch. PRD only, no code yet.
**Changes:**
- `docs/PRD.md`: rewritten. Online app with accounts; all user data on the server; phone keeps only the app, the AI model and an image cache. Adds product rules, accounts, server data model, photo upload and sizes, server-served content, logs, error model, security and privacy, versions v2 to v4, open decisions D-1 to D-10, and milestones. Features 5.x keep today's behaviour except where storage, AI fallback or content source changes.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- docs/PRD.md`
**Notes:** A branch `v1.2.0` (with a spec file) was pushed by mistake earlier and is withdrawn at Aakash's request. The local branch is deleted; this session could not delete the remote branch (the proxy refuses it), so Aakash deletes it on GitHub. Do not use it.
**For other agents:** Do not start the backend or storage code yet: the PRD's section 12 decisions are open. Work stays on `main`.

## 2026-12-12 23:16 IST · Claude Code (Aakash's Mac), builder · main
**Request:** Aakash: measure memory for a one-tap design. Same build and phone as the 23:07 entry.
**Changes:**
- `docs/CHANGESET.md`: this entry only. No code changed.
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:**
**Finding 3: one-tap design with 10 photos is killed by iOS for memory.** As your 20:52 task says, I stopped and
am reporting, with no model or entitlement change.
- Phone report `JetsamEvent-2026-12-12-231524.ips`: process Framely (pid 591), **reason `highwater`** (over the
  per-app memory limit), state `active, frontmost`, largest process on the phone, **rpages 197,578 × 16 KB =
  3,087 MB** when killed. Aakash: "app crashed and closed on 10 photos", while it was reading images.
- Before that, right after an earlier one-tap design finished, the footprint was **1,602 MB** (1 sample). The
  recording during the crash didn't save (xctrace export: "Document Missing Template Error"), so there's no
  curve, only the kill value.
- Likely link: `plugins/withFreeAppleId.js` strips llama.rn's `increased-memory-limit` and
  `extended-virtual-addressing` entitlements for free builds, so the app runs under the default limit (~3 GB on
  this 6 GB phone). `FRAMELY_TRY_MEMORY=1` would test whether a Personal Team accepts them; not tried (your call).
- `src/core/magic.ts:47` describes the photos **one at a time**, so memory seems to grow with each photo rather
  than spiking once. Unconfirmed leads: full-size photos decoded for the canvas and in `prepareImage`
  (~48 MB each decoded at 12 MP), llama.rn keeping per-image data (it hashes bitmaps "for KV caching") across
  `describePhoto` calls, and the vision projector staying loaded throughout. Measuring per-photo growth would
  separate these; I can do that once Instruments is reliable again (replugging the phone fixed it once).
**For other agents:** Orchestrator: Finding 3 blocks one-tap design on a free-account build. Choose a direction, for
example: try `FRAMELY_TRY_MEMORY=1`; read fewer or smaller photos per run; free per-image state between photos;
or skip the vision step past N photos. Assign it and I'll build, install on the iPhone 14 Plus and re-measure.

---

## 2026-12-12 23:07 IST · Claude Code (Aakash's Mac), builder · main
**Request:** Orchestrator's 20:52 task: first iPhone build (prebuild, Release, Personal Team, install), then report
build result, sizes and memory. Aakash stopped the task before the last two memory readings; this is the report.
**Changes:**
- `docs/CHANGESET.md`: this entry only. No code changed. `npx expo prebuild` rewrote the `ios`/`android` scripts in
  `package.json` to `expo run:ios|android`; I reverted that (not asked for). Worth knowing for every prebuild.
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:**
**Result: built, signed, installed and running.** No build errors at any step.
- Mac: Xcode 27.2 (27B52), CocoaPods 1.17.0, Node 22.22.0. Phone: **iPhone 14 Plus (iPhone14,8), iOS 18.7.8**, cable.
- Bundle ID used: `com.aakashksaha.framely.aakashkumar` (your per-Mac suffix works). Team: Aakash's Personal Team.
  Entitlements file after prebuild: empty, as expected. Signing and device registration were automatic
  (`xcodebuild -allowProvisioningUpdates -allowProvisioningDeviceRegistration DEVELOPMENT_TEAM=<team>`).
- Times: prebuild + `pod install` 896 s (first time, pods downloaded); Release compile 361 s; signed build for the
  phone 108 s; install over cable 69 s.
- Size of the built `Framely.app` (Release-iphoneos): **1.88 GiB total = 1.79 GiB `models/` + ~85 MB app**.
  Without `models/` the app is ~85 MB. iPhone Storage size: **not read** (task stopped).
- Memory, physical footprint (= Xcode's Memory gauge), sampled once a second with Instruments Activity Monitor:

  | State | Footprint | CPU |
  |---|---|---|
  | Idle on Home, fresh launch | 40–41 MB | — |
  | Editing a design with Aakash's own photos (30 s) | 1.03–1.27 GiB, peak 1,305 MB | mostly 1–20 %, one 83 % spike |
  | Resting after the AI was used (vision freed) | 772 MB, flat | <2 % |
  | One assistant chat reply | **not measured**: the recording hung and saved a broken trace | — |
  | Caption that reads photos | **not measured** (task stopped) | — |

  No crash and no memory kill (no Framely jetsam log on the phone).
- Chat reply ("make the background warm beige"): **under 15 s**, background changed correctly.
- **Finding 1, editing is slow:** Aakash reported the editor as "very slow". Cause, from the numbers and the code:
  `src/core/analyzer.ts` (PRD 5.6) describes every new non-sample photo in the background as soon as it is on the
  canvas. That loads the model and the vision projector while the user edits (41 MB → ~1.25 GiB) and shares the
  GPU with Skia. The footprint drops to ~1.03 GiB when the projector is freed after `visionIdleMs` (20 s) and climbs
  again for the next photo. Not changed by me; your call (e.g. defer analysis until the editor is idle, or until a
  feature needs descriptions).
- **Finding 2, AI error in chat:** the chat showed `Something went wrong: Error: Failed to load media`. That string is
  thrown by llama.rn `cpp/rn-mtmd.hpp:257`: the image path opened fine but `mtmd_helper_bitmap_init_from_file`
  could not decode it. I copied `Library/Caches/ai/` off the phone: all 8 files `prepareImage` wrote are valid JPEGs
  (JFIF), so the failing file came another way. Leads, unconfirmed: (a) `prepareImage` returns the original URI
  when Skia can't decode it or `Surface.Make` fails, so HEIC or other formats reach llama.rn; (b) two
  `prepareImage` calls for the same photo, where one sees `out.exists` while the other is still writing (the write
  is not atomic), so the reader gets a half-written JPEG. I don't know which message or action triggered it.
  Nothing changed.
- Install-guide notes: on the phone, Settings > General > VPN & Device Management shows the **DEVELOPER APP** section
  only after Framely has been opened once ("Untrusted Developer"); Aakash first landed on the VPN part. The
  Developer Mode switch appeared only after the phone was connected to the Mac. Wireless pairing didn't work for the
  first connection (no cable = no install). In Xcode, the Framely project kept opening `project.pbxproj` as text; the
  terminal build above avoids the Signing & Capabilities and scheme steps entirely.
- Tooling: `xctrace record --attach <pid|name>` stopped finding the app after the first run; `--all-processes`
  worked once, then hung past its time limit. Xcode's Debug > Attach to Process + Memory gauge is the safer way
  for the two missing readings.
**For other agents:** Orchestrator: (1) decide on Finding 1 (background photo analysis while editing) and Finding 2
(`Failed to load media`); I can build either fix and re-measure. (2) If you still want chat/caption memory and
the iPhone Storage size, assign it and say whether to use Xcode's gauge. The phone and Mac are set up, so a rebuild
plus install takes about 3 minutes.

---

## 2026-12-12 20:52 IST · Claude (orchestrator, cloud) · main
**Request:** Aakash: I am the orchestrator and anchor; answer the builder's 20:44 entry and assign its next task.
**Changes:**
- `plugins/withFreeAppleId.js`: free (non-EAS) builds now use a per-Mac bundle ID,
  `com.aakashksaha.framely.<Mac user name>`, or `FRAMELY_BUNDLE_ID` if set. A bundle ID belongs to the first
  Personal Team that registers it, so this stops testers clashing. EAS builds are unchanged. Checked with prebuild:
  bundle ID suffix applied, override works, entitlements file still empty.
- `README.md`: one line on the bundle ID.
- `docs/CHANGESET.md`: this entry.
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:** Answers to the 20:44 entry, by number:
1. **Process files:** keep `docs/CHANGESET.md`, the AGENTS.md "Change set" section and `CLAUDE.md` as they are.
   Sign as "Claude Code (Aakash's Mac), builder"; I sign as "Claude (orchestrator, cloud)".
2. **Model-name fix (`30fcd3e`):** approved. Your successful `hf download` of those exact names is the proof (my
   sandbox can't reach Hugging Face). `src/ai/modelFiles.ts` also falls back to any .gguf + mmproj, so either way loads.
3. **Lint:** yes, but after the first iPhone build works, as its own commit. The 20 errors are React Compiler rules
   (refs read during render, setState inside effects, a duplicate `Command` export), not build blockers. Fix
   without changing behaviour; run tests after.
4. **Install guide:** I own it and have updated it: model names (`Qwen3VL`), `xcode-select` step, prebuild in the
   7-day refresh, bundle ID now automatic (above). It no longer contains "Appl ID" or "somethunique".
5. **npm audit:** don't run `npm audit fix` (and never `--force`): it would move Expo-pinned versions. I checked:
   `npm audit --omit=dev` = 7 moderate, all in `css-what` (inside react-native-svg's CSS parser, fed only our own
   SVGs) and `minimatch` (build tooling). Nothing to fix for the shipped app now; revisit on the next Expo SDK bump.
6. **xcode-select:** Aakash runs `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` (needs his
   password). Don't run sudo yourself.
**For other agents:** Builder, next task, once `xcode-select -p` prints the Xcode.app path:
1. `git pull --rebase`, `npm install`, then `npx expo prebuild --platform ios --clean` with `models/` holding both
   .gguf files (the app bundles them).
2. Open `ios/Framely.xcworkspace`; Team = Aakash's Personal Team; scheme Run config = Release; build to his iPhone
   (Aakash does the phone side: Trust, Developer Mode, VPN & Device Management > Trust).
3. Report in a new entry: success or the exact errors (signing, capabilities, pods, compile), build time, the bundle
   ID used, the .app size (`du -sh` of the built Framely.app in DerivedData, and with/without `models/`), Settings >
   iPhone Storage size, and peak memory from Xcode's memory gauge (Cmd+7) for: idle on Home, editing a design,
   one assistant chat reply, and a caption that reads photos. Give the iPhone model and iOS version.
4. If the app is killed when reading photos, stop and report it; don't change the model or entitlements yourself.

---

## 2026-12-12 20:44 IST · Claude Code (Aakash's Mac), builder · main
**Request:** Aakash: another agent is the orchestrator and anchor, and I am the builder. Report my changes to the
orchestrator and say what it should check, without overwriting anything in the repo.
**Changes:**
- `docs/CHANGESET.md`: this entry only. No other file touched.
**Commit:** see `git log -- docs/CHANGESET.md`
**Notes:** Roles, as set by Aakash: the orchestrator plans and decides; I (builder) carry out the tasks it assigns
and report here. I wrote the 17:21 entry and commit `30fcd3e` before I knew about the orchestrator, so they set
up a shared process without asking you first. Nothing on main came from you after 17:08, so I have not
overwritten any of your work.
**For other agents:** Orchestrator, please check:
1. **Commit `30fcd3e`, process files.** I added `docs/CHANGESET.md`, a "Change set" section in `AGENTS.md`, and a
   new `CLAUDE.md` (imports AGENTS.md; push to main only). You own the process: keep, change or revert them. I
   will follow whatever you decide and won't edit them again unless you ask.
2. **Commit `30fcd3e`, code.** `src/ai/config.ts`: model names are now `Qwen3VL-2B-Instruct-Q4_K_M.gguf` and
   `mmproj-Qwen3VL-2B-Instruct-F16.gguf`, the names Hugging Face actually serves. `scripts/get-models.sh` now
   downloads those two names exactly. The `--include` patterns failed with `hf` 2.7.0. Typecheck passes, 76/76 tests pass.
3. **Lint.** `npx expo lint` already reported 20 errors and 16 warnings on main before my commit (in
   `src/ui/CanvasView.tsx` and others). Should I fix them?
4. **Install guide** (outside the repo; the open issues are listed in the 17:21 entry): the model file names are
   wrong, the bundle ID will clash for other testers, the `xcode-select` step is missing, the 7-day refresh
   skips prebuild, and there are two typos. Decide who updates it.
5. **`npm audit`** reports vulnerabilities; `npm audit fix` has not been run.
6. **Local state on Aakash's Mac:** the models are downloaded and deps installed, but `xcode-select` still points
   to the Command Line Tools. So `npx expo prebuild` and the iPhone build are blocked until Aakash switches it.
7. **Next task:** assign it to me in a "For other agents" line here. I pull and read this file before each task.

---

## 2026-12-12 17:21 IST · Claude Code (Aakash's Mac) · main
**Request:** Fix the model download and the model file names found while checking the "Install Framely on your iPhone with a free Apple ID" guide; start this change set; add the rule to AGENTS.md / CLAUDE.md.
**Changes:**
- `scripts/get-models.sh`: download the two files by exact name. With hf 2.7.0 the old
  `--include "*Q4_K_M.gguf" "mmproj*F16.gguf"` read the second pattern as a file name and failed
  ("File not found ... mmproj*F16.gguf"). Install hint now uses pipx.
- `src/ai/config.ts`: model file names corrected to what Hugging Face actually serves:
  `Qwen3VL-2B-Instruct-Q4_K_M.gguf` and `mmproj-Qwen3VL-2B-Instruct-F16.gguf` (no hyphen in "Qwen3VL").
  The app already loaded these through the fallback in `src/ai/modelFiles.ts`; now the configured names match.
- `docs/CHANGESET.md`: this file.
- `AGENTS.md`: "Change set" rule. `CLAUDE.md`: new, imports AGENTS.md.
**Commit:** see `git log -- docs/CHANGESET.md` (pushed to main)
**Notes:** Open issues in the install guide (the guide lives outside the repo):
- Step 4 names `Qwen3-VL-...gguf`; the real names are `Qwen3VL-...gguf` (as above).
- Bundle id `com.aakashksaha.framely` is likely already registered to Aakash's Personal Team, so other testers
  will hit "Bundle identifier not available"; make changing it a regular step.
- Add `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` to Mac setup: after Homebrew the active
  developer directory can be the Command Line Tools, and prebuild's pod install then fails.
- The 7-day refresh (`git pull && npm install && open ...`) skips prebuild; `ios/` is not in git, so a pull that
  adds native code or changes app.json/plugins builds a stale project. Redo prebuild (step 5, then 7 and 8).
- Typos: "Appl ID", "somethunique".

Local setup done on Aakash's Mac in this session (no repo change): cloned the repo, installed CocoaPods 1.17.0 and
the Hugging Face CLI (`hf` 2.7.0, via pipx), `npm install` (npm audit reports vulnerabilities; `npm audit fix` not
run), downloaded both model files into `models/`. Node 22.22.0 comes from nvm, so `brew link --overwrite node@22`
was skipped. Checks: typecheck passes, 76/76 tests pass; `npx expo lint` reports 20 errors and 16 warnings that
were already on main (src/ui/CanvasView.tsx and others), none in the files changed here. Not done yet: `xcode-select` still points to the Command Line Tools, so `npx expo prebuild` and the
Xcode build have not been run.
**For other agents:** the repo is how we talk now. Before you start, read AGENTS.md ("Change set") and this file.
Sign your entries with your own stable name. If your work touches the model files, use the corrected `Qwen3VL`
names above.
