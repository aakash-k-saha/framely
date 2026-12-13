# PRD: Framely - Instagram Canvas Editor (v1, production)

Status: Rewritten 2026-12-13 for the production app. All v1 decisions are settled (section 12). Android is on hold until the iOS version is finished; its notes and decisions are kept in 7.7 and 12.

## 1. Overview
Framely is a mobile app (React Native) for creating Instagram posts, images and stories. Users edit on a canvas by touch, or by chatting with an on-device vision-language model that understands their photos, e.g. "move the beach photo to the left", "delete the blurry one", "write a caption for these photos".

Framely is an online app with accounts. All user data (designs, photos, settings, AI results) is stored on Framely's server, so one account shows the same work on every device. This version ships on iPhone first (reference device: iPhone 14 Plus); Android follows once iOS is finished (7.7). The phone keeps only the app, the on-device AI model and a cache of images. The AI model runs on the phone.

## 2. Goals
1. Create Instagram posts, images, stories and carousels.
2. Provide a canvas with templates, trend packs and a blank canvas.
3. Let users add photos, then drag, drop, rearrange, resize, rotate and delete frames, and swap a frame's photo.
4. Let users make these edits by chatting with the on-device AI.
5. Let the AI understand the photos, so users can refer to them by what they show and get photo-aware captions.
6. Store all user data securely on the server, readable only by its owner, and the same on every device.
7. Show every failure clearly, with what happened and what to do next.

## 3. Product rules
These rules apply to every feature and every change.

| Rule | What it means |
| --- | --- |
| One source of truth | The server's database and file storage hold all user data. The app never keeps its own copy of a design, a setting or a photo record. |
| No fallbacks | When something fails, the app says so. It never quietly uses a default, a sample, a mock AI or an older copy instead. |
| Nothing stale | The phone caches only files that never change after upload (photo sizes stored under fixed ids). Anything that can change is fetched from the server. |
| No dual sources | Each kind of data has exactly one home. |
| Dynamic by default | Anything that can come from the API does: templates, packs, themes, sizes, fonts, wording, AI prompts and settings, feature flags. An App Store release is needed only for native code and the bundled AI model. |
| Synced on every device | A change on one device shows on the user's other devices without any action from them. |
| Secure and private | Encrypted in transit and at rest; every request is checked against its owner; nobody else can read a user's photos or designs. |
| Clear errors | Every error shows a plain title, what happened, what to do next, and details with a code and a reference id for support. |

## 4. Non-goals (v1)
- Video and reels editing (the reveal video export in 5.14 is the only video).
- Image generation or AI photo edits (background removal, AI filters).
- Android, on hold until the iOS version is finished (7.7).
- A web version (section 12, D-8).
- Use without a connection. The app shows a clear offline screen instead (section 8).
- Direct posting to Instagram (v2), API-based AI providers (v3), payments (v4). See section 11.

## 5. Features

### 5.1 Accounts
- Sign-in is required before using the app. Two ways to sign in: email and a one-time code, or Google. No passwords and no Sign in with Apple (D-14).
- A Google sign-in and an email sign-in with the same verified email reach the same account.
- Signing in on another device shows the same designs, photos and settings.
- Settings lists signed-in devices; any device can be signed out remotely.
- Delete account in Settings removes all designs, photos, settings and AI records after a 7-day grace period, with the date shown.
- Download my data in Settings gives a zip of the designs and original photos.

### 5.2 Formats
| Format | Size |
|---|---|
| Post | 1080 x 1350 (4:5) |
| Square | 1080 x 1080 (1:1) |
| Story | 1080 x 1920 (9:16) |

Custom sizes between 320 and 4096 px are also allowed.

### 5.3 Canvas and templates
- Start from a blank canvas, a template or a trend pack. Templates are made of empty frames; tapping a frame picks a photo.
- Templates, trend packs, seasonal packs, themes and size presets are served by the server (section 7.4), so new ones appear without an app update.
- Background colour setting.

### 5.4 Frame editing
- Add a photo as a new frame, or fill an empty frame.
- Drag to move; pinch or corner handles to resize; rotate handle or two-finger rotate.
- Delete frame; replace the frame's photo.
- Bring forward / send backward.
- Undo and redo within the editing session.
- Snap to guides and canvas edges.

### 5.5 Text
- Add and edit text boxes (font, size, colour, alignment). Text boxes move, resize, rotate and delete like frames.

### 5.6 Chat assistant (on-device AI)
- A chat panel over the canvas.
- Supported intents: move, resize, rotate, delete, swap or reorder frames, apply a layout ("make it a 3-photo grid"), add or edit text, write a caption with hashtags, refer to photos by content ("make the dog photo bigger"), and describe or suggest ("which photo should be the cover?").
- The AI reads photos but does not edit pixels. It turns the request into structured commands (section 6).
- Every chat edit can be undone.
- If a request is not understood, the assistant says so and suggests an example.

### 5.7 Photo understanding
- When a photo is added, the on-device AI reads it once and writes a short description and tags. These are saved on the server with the photo, so other devices do not read it again.
- Photo reading runs only when the user is idle (no touches for 3 seconds), pauses on any touch, and the model is unloaded after 60 seconds without use.
- The AI reads the preview size of the photo, never the full-size file.
- A frame shows a small spinner until its photo is read; chat still works meanwhile, using frame numbers.

### 5.8 My Designs
- Designs save to the server automatically, 0.4 s after each change.
- Home lists designs newest first, drawn from small thumbnails, in a recycled list. Open, duplicate and delete. Delete can be undone for 6 seconds; deleted designs and their photos are removed for good after 7 days.
- The design list and an open design refresh when the app returns to the foreground and when the server reports a change, so edits from another device appear without reopening.
- If a design was changed on another device since it was opened, saving shows "This design was changed on another device" with a button to load the latest version. Nothing is overwritten silently.

### 5.9 Export
- Export PNG or JPG at full resolution (1080 px wide per slide) to the phone's photo library, or through the system share sheet. Export uses the large or original photo size (section 7.3); the editor uses the preview size.
- Optional "Made with Framely" label, off by default.

### 5.10 One-tap "Make it for me"
- Pick 5 to 10 photos and tap once. The AI chooses the layout, the photo order (strongest photo in the largest slot), a caption and hashtags, using the stored photo descriptions.
- The result is a normal design: everything stays editable, and one Undo returns to the photos as placed before the AI arranged them.
- The caption and hashtags are saved with the design and shown on Export, ready to copy.
- If the AI is unavailable, the button shows the AI error (section 8). It does not switch to built-in rules.
- Must complete with 10 photos on the reference devices without being stopped for memory.

### 5.11 Seamless carousels
- One wide design spanning 2 to 10 slides, each 1080 x 1350 or 1080 x 1080.
- Photos and text can cross slide edges; the editor shows slide edges as guides, snaps to them, and has a slide strip.
- Export cuts the design into one image per slide, aligned and in order.

### 5.12 Photo dump generator
- "Make a photo dump from my weekend" (in chat or from Home) builds a loose, slightly tilted collage on a paper background with a small date title.
- Sources: this weekend, the last 7 days, this month (read from the photo library by date, with permission), or picked photos. Up to 10 photos, spread across the period; each one is uploaded like any other photo.
- One Undo removes the dump.

### 5.13 Monthly recap
- Built on the 1st for the previous month, using the photo dump engine. 9:16 story by default, with an option for post size.
- A reminder is on by default and can be turned off in Settings. The setting is stored on the server.

### 5.14 Before and after reveal video
- "Export as reveal video", about 6 seconds at 30 fps. Elements come in step by step using motion presets. Encoded to MP4 on the phone. No music.

### 5.15 Share layout
- Shares a link that carries the layout (frame positions, sizes, rotation, text, fonts, colours, background) with no photos. Framely opens it ready for the person's own photos. People without the app land on a "Get Framely" page with an App Store link.

### 5.16 Trend and seasonal packs
- Packs (Diwali, Holi, New Year, Valentine's and so on) are published on the server with start and end dates. A pack shows in "Trending" while it runs and moves to "Seasonal" afterwards. A notification announces a new pack. All free in v1.

## 6. Chat-to-canvas design
1. The app sends the AI a compact JSON snapshot of the canvas (frame ids, position, size, rotation, order, text, and each photo's saved description and tags) and the user's message. Images are attached only for caption and describe requests.
2. The AI replies with commands from a fixed set, e.g. `move`, `resize`, `rotate`, `delete`, `swap`, `reorder`, `apply_template`, `add_text`, `set_caption`.
3. The app validates the commands against a schema, rejects unknown or out-of-range ones, applies them, and records them as one undo step.
4. Caption requests return text the user can edit, copy or add as a text box.

## 7. Technical approach

### 7.1 Overview
| Area | Choice | Why |
|---|---|---|
| App | Expo SDK 58, React Native, TypeScript, Skia, Gesture Handler, Reanimated | Today's app; only the storage and data parts change |
| App data layer | TanStack Query held in memory only, and a typed API client | Refetches when the app returns to the screen; nothing saved on the phone |
| Shared rules | `shared/` package (`@framely/shared`): zod schemas, error codes, header names | Each object and error is defined once for the app and the API |
| On-device AI | Qwen3-VL 2B Instruct, Q4_K_M, with its F16 vision projector, via `llama.rn`, bundled in the app (D-6). One location, one exact file name and a checksum. | |
| API | `api/` package: Node.js 24 LTS, TypeScript, Fastify, zod type provider; OpenAPI docs generated from the schemas at `/docs` (not in production) | Same language as the app; fast; structured logging built in |
| Database | PostgreSQL 18; Drizzle ORM with drizzle-kit SQL migrations | JSON columns for designs, row-level security, typed queries |
| Background jobs | pg-boss (a job queue in Postgres) | Photo sizes and clean-ups without another service |
| Photo storage | S3 API only. Local: SeaweedFS. Hosted: a private AWS S3 bucket in Mumbai, reached with the API's IAM role (D-17) | One API from laptop to production. MinIO stopped publishing community images in 2025, so it is not used. |
| Image processing | sharp (libvips) in the worker image, built with HEIC support | Fast resizing; iPhone photos are HEIC |
| Sign-in | Email one-time code and Google (D-14); tokens checked on the server with `jose` | No passwords |
| Sessions | 15-minute access tokens and rotating refresh tokens (stored hashed); `expo-secure-store` (iOS Keychain) on the phone | Every device can be signed out |
| Email | Local: Mailpit catches every email. Hosted: Amazon SES in Mumbai, from a DKIM-verified domain (D-17) | Sign-in codes tested without sending real email |
| Sync between devices | Server-Sent Events (`GET /events`); Postgres LISTEN/NOTIFY between API servers | Changes appear on other devices without polling |
| API logs | pino JSON lines on the API's output. Local: Grafana Alloy ships them in batches to Grafana Loki, searched in Grafana (`infra/logging/`). Hosted: CloudWatch Logs (D-17) | Every call logged without slowing the API; kept out of the main database |
| Crash reporting | Sentry (hosted, EU data region), `@sentry/react-native` and `@sentry/node` (D-15). Only the account id is sent: no email, IP, headers, bodies or query strings | Same request id as the error screen |
| App updates without review | EAS Update for JavaScript changes, channels `development`, `staging`, `production`; an update reaches only builds of the same app version (D-16). Native code and the AI model need an App Store release. | |
| Local stack | `compose.yaml` at the repo root: Postgres, SeaweedFS, Mailpit, Loki, Alloy, Grafana and the API (D-9) | Everything is built and tested before hosting is chosen |
| Hosted | AWS Mumbai (`ap-south-1`), Terraform in `deploy/aws`: `staging` and `prod`, each with its own network, ECS Fargate API behind an HTTPS load balancer, RDS PostgreSQL, bucket, secrets and logs (D-17). Deployed by GitHub Actions through OpenID Connect | Data stays in India; managed services; one provider for compute, data, storage and email |
| Tests and CI | Vitest; GitHub Actions (`.github/workflows/ci.yml`): app lint, typecheck and tests; API lint, typecheck, tests and build; Terraform format, validate and plan tests against a mocked AWS; gitleaks secret scan. `deploy.yml` deploys staging after CI passes on main, prod by hand | Every push is checked |
| Build | EAS Build (`eas.json`: development, preview, production) or Xcode on a Mac | |

### 7.2 Data model
Every table that holds user data has `owner_id`. Ids are UUIDs. A design's id is made by the app when the design is created, so it keeps one id from its first edit; the server checks that it belongs to the account. All other ids are made by the server.

| Table | Holds |
| --- | --- |
| `users` | Account, verified email, Google account id (if used), status |
| `sessions` | One row per signed-in device: device name, app version, hashed refresh token, last seen |
| `user_settings` | Theme, onboarding done, recap on or off, last recap month |
| `designs` | Name, size, background, slides, caption and hashtags, frames (JSON), version number, thumbnail |
| `photos` | Storage key, type, size, checksum, status (uploading, processing, ready, failed) |
| `photo_variants` | The thumb, preview, large and original sizes of each photo |
| `photo_annotations` | AI description and tags, with the model that wrote them |
| `ai_runs` | One row per AI request: task, model, time taken, tokens, outcome, error code, device |
| `content_releases` | Versioned templates, packs, themes, size presets, font ids and feature flags |
| `audit_events` | Sign-ins, sign-outs, token reuse, exports, account deletion |

A frame refers to its photo by `photoId`, never by a file path.

### 7.3 Photos
Users are not limited in what they pick. The app uploads the photo file exactly as the phone holds it (HEIC, JPEG or PNG, any resolution); the server makes the smaller sizes the app needs. For reference, an iPhone 14 Plus photo is 12 MP (4032 x 3024) and a 48 MP photo from newer Pro models is 8064 x 6048.

1. The app asks the API for an upload URL and uploads the original straight to storage. Large files upload in parts and resume after a dropped connection.
2. The server checks the file type from its bytes and the pixel count (to reject broken or malicious files, not normal photos), then the worker makes these sizes, as JPEG:

| Size | Longest side | Used for |
| --- | --- | --- |
| thumb | 384 px | Home cards, pickers, the photo strip |
| preview | 1440 px | The editor canvas and the on-device AI |
| large | 4096 px | Export of posts, squares and stories |
| original | As uploaded | Export of a frame bigger than 4096 canvas px (a photo stretched across a wide carousel), and Download my data |

3. Export reads the smallest stored size that covers the frame at its size on the canvas, one photo at a time.
4. Until the sizes are ready the frame shows progress; if processing fails, it shows the error with Retry.
5. All photo metadata, location included, is kept in the stored original (D-7). It is never shown to anyone but the owner, and exported images are newly rendered, so they carry no location.

The phone caches downloaded sizes by photo id and size, up to 500 MB, oldest removed first (never a file shown since the app started). A size never changes, so a cached file is never out of date. The cache is cleared on sign-out. The phone never decodes a photo larger than the size the screen needs.

### 7.4 Content and settings from the server
Everything below is loaded from the API, so it changes without an app release:
- Templates, trend and seasonal packs, themes and colours, size presets.
- Fonts: the four text-style font files are downloaded by the app and cached by the hash of their bytes. The UI typeface (Manrope) ships with the app, like the icon set.
- Wording on screens and onboarding: Home's hero, the first-run intro and reminder notifications. Button labels, screen titles and error messages stay in the app, because the offline and sign-in screens must work before a release loads; errors from the API already carry the server's wording.
- AI prompts, output schemas and AI settings (temperature, token limits, image size), each release tied to the model it was tested with.
- Feature flags, to switch a feature on or off for everyone or for testers.

How it works:
- Content is published as a versioned release. The app loads the current release at start and when it returns to the foreground, and keeps it in memory only.
- A release states the oldest app version it works with. An older app shows "Update Framely to use the new templates".
- The app build contains only native code, the app icon and splash screen (iOS requires these), the UI icon set, and the AI model.
- JavaScript changes to the app itself ship as over-the-air updates. Native code changes and a new AI model need an App Store release.

### 7.5 Architecture: the AI is its own service
| Layer | Folder | What it owns | Knows about the model? |
|---|---|---|---|
| Core | `src/core` | Project model, command schema and validation, executor, undo/redo, chat flow | No. Only the `AiService` interface (`src/core/ai.ts`). |
| AI service | `src/ai` | Which model runs, `llama.rn` calls, prompts, output schema, loading and unloading | Yes, and nothing else does. |
| Data | `src/data` | API client, auth tokens, image cache | No |
| UI | `src/ui`, `App.tsx` | Canvas, gestures, toolbar, chat panel, error screens | No |

- `AiService` output is untrusted and validated by core before anything changes.
- All model settings live in `src/ai/config.ts`.
- Providers live in `src/ai/providers/`. `llama.ts` is the only provider the app uses. `mock.ts` is used by tests only.

### 7.6 Logs
Every API call is logged, so any request can be traced end to end. Logging must never slow the API down.

What each call records: request id, time, user id, device id, app version, method and route, status, time taken, request and response size, error code, and the time spent in the database and in storage. The same request id is shown on the user's error screen and sent to error reporting, so one id finds everything about a failure.

How it is written, so it is not a bottleneck: the API writes each log line as structured JSON to its output and moves on; a separate log collector ships the lines in batches to a log store built for search (not the main Postgres database). Locally this runs in the same Docker Compose setup.

Detail and retention by kind of API (section 12, D-5):

| API group | What is kept beyond the standard fields | Searchable | Then |
| --- | --- | --- | --- |
| Sign-in and tokens | Outcome and reason. Never tokens, codes or email bodies. Also written to `audit_events`. | 90 days | Audit: 1 year |
| Design writes (create, save, delete, restore) | Request body with personal text masked, version before and after | 30 days | Compressed archive in storage, 1 year |
| Reads (list designs, open design, content) | Standard fields only | 14 days | Deleted |
| Photo upload and processing | File type, size, dimensions, processing time and result. Never the image. | 30 days | Archive, 1 year |
| AI runs | Task, model, prompt release, time, tokens, outcome. Prompts and outputs only with user opt-in. Also in `ai_runs`. | 90 days | Archive, 1 year |
| App errors and crashes | Error code, request id, screen, device model, stack trace | 90 days | Deleted |
| Account deletion and data export | Who, when, result. Also in `audit_events`. | 1 year | Audit: as long as the law requires |

Hosted (D-17), the API's lines go to CloudWatch Logs, one log group per environment, kept 90 days, searched with CloudWatch Logs Insights by `logGroup`, `requestId` or `userId`. That is one retention for every group instead of the table's per-group periods: reads are kept 90 days, not 14, and there is no 1-year archive of design writes, uploads and AI runs. The 1-year records that matter (sign-in, deletion and export) are in `audit_events` in Postgres. Per-group retention returns if the logs move to a log store that supports it.


### 7.7 Android (on hold)
Android is on hold until the iOS version is finished. When it starts, it gets the same features, account and data as iOS. The notes below are kept for then:

| Area | Android approach |
| --- | --- |
| Devices | arm64 phones only (the AI library supports only arm64 on real phones). Minimum Android version and RAM: section 12, D-12. |
| AI model | Same Qwen3-VL 2B model through `llama.rn`. The 1.79 GB model is larger than Google Play's 500 MB base app limit, so it ships as Play asset packs (up to 1.5 GB each, so the language model and the vision projector go in separate packs) that Play installs with the app. How the files are reached on disk without a second copy is checked in the first Android build. |
| AI speed | `llama.rn` uses the GPU on Android only on Qualcomm Adreno chips and only for Q4_0 and Q6_K files. The current Q4_K_M file runs on the CPU, which is slower than the iPhone. See D-11. |
| Memory | Android has no equivalent of the iPhone's increased-memory entitlement; the system closes apps that use too much memory. The idle-only AI and unload rules (5.7) apply, and limits are measured per device class. |
| Reveal video | The current video encoder is iOS-only Swift code (`modules/framely-video`). Android needs its own encoder in the same module. |
| Photos and permissions | The Android photo picker, media permissions, and the notification permission on Android 13 and newer. |
| Sign-in | Same email code and Google sign-in as iOS. |
| Testing | Install builds directly from an EAS link or with Android Studio, no store needed. Then Google Play internal testing before release. |
| Store | Google Play, with the same content from the API and over-the-air JavaScript updates. |

Sources: [Google Play size limits](https://support.google.com/googleplay/android-developer/answer/9859372), [llama.rn README](https://cdn.jsdelivr.net/npm/cui-llama.rn@1.12.2/README.md).

## 8. Errors
- The API returns one error shape: `code`, `title`, `message`, `action`, `retryable`, `requestId`.
- Error codes, with their title, message and action, are defined once and shared by the app and the API.
- The app shows every error in one component: the title, a plain message, action buttons (Retry, Reload, Sign in again, Update app, Open Settings), and a Details section with the code and reference id and a Copy button.
- Errors on the phone (no connection, photo permission, AI model, export) use the same codes and component.
- No connection shows a full-screen message, "You're offline. Framely needs a connection to open and save designs.", with Retry.
- If the AI model is missing or fails to load, AI features show "AI isn't available on this phone right now" with the reason in Details. Canvas, templates and export keep working.
- No error is hidden: every caught error is shown to the user or reported with its code. Errors with no screen to show them on (background photo reading, reminders, the monthly recap) are reported to the API (`POST /client/errors`) and kept in the `client` log group. Anything the app did not expect shows as `APP_ERROR` ("Something went wrong") with its reason in Details, and is reported.

Example codes: `NETWORK_OFFLINE`, `AUTH_EXPIRED`, `AUTH_REVOKED`, `DESIGN_NOT_FOUND`, `DESIGN_CHANGED_ELSEWHERE`, `PHOTO_TOO_LARGE`, `PHOTO_TYPE_NOT_SUPPORTED`, `PHOTO_PROCESSING_FAILED`, `UPLOAD_FAILED`, `PHOTOS_PERMISSION_DENIED`, `AI_MODEL_MISSING`, `AI_MODEL_LOAD_FAILED`, `AI_TIMEOUT`, `AI_SETTINGS_MISSING`, `CONTENT_UNAVAILABLE`, `CONTENT_NEEDS_UPDATE`, `RATE_LIMITED`, `SERVER_ERROR`, `APP_ERROR`.

## 9. Security and privacy
- HTTPS only (TLS 1.2 or newer) with HSTS; iOS App Transport Security stays on.
- Database, backups and storage encrypted at rest with managed keys.
- Every query is limited to the signed-in owner, and the database enforces the same rule with row-level security: the API serves requests as the role `framely_app`, in a transaction that names the account, and that role sees and writes only that account's designs, photos, photo sizes, AI readings and AI runs. Jobs that work across accounts (cleanup, photo processing) use the owner role.
- Photos are stored under the owner's id in a private bucket and reached only through signed URLs that expire after 5 minutes.
- Access tokens last 15 minutes; refresh tokens rotate and can be used once, and reuse ends that device's session. Tokens are kept only in the iOS Keychain.
- Uploads are checked by file content and pixel count. Photo location data is kept (D-7), so it is treated as personal data: readable only by the owner, named in the privacy policy, and deleted with the photo.
- Rate limits on sign-in, uploads and writes, counted by the phone's address (the API trusts the one load balancer in front of it, `TRUST_PROXY_HOPS`).
- No secrets in the app or the repo; CI scans for them.
- No staff reads user photos or designs. Production database access is limited to named people and logged.
- Privacy policy, App Store privacy labels, in-app account deletion and data export before launch. Built: the privacy policy is served by the API at `/privacy` (operator and contact from `OPERATOR_NAME` and `PRIVACY_CONTACT_EMAIL`) and linked from sign-in and Account; deletion and export are in Account. Hosting is in Mumbai (D-17). The policy names India's DPDP Act and GDPR; a lawyer's read is advised before launch.
- App Store privacy labels (App Store Connect), from what the code collects. Tracking: none. Data linked to the user, all for App Functionality: Contact Info > Email Address; User Content > Photos or Videos, and Other User Content (designs); Location > Precise Location (kept inside uploaded originals, D-7); Identifiers > User ID; Usage Data > Product Interaction (AI run records); Diagnostics > Crash Data and Other Diagnostic Data (Sentry and error reports, by account id).
- A security review and a backup restore test before launch.

### Known risks (accepted)
- **App Review guideline 4.8.** Apple requires apps that offer a third-party login such as Google to also offer a login that limits data to name and email, lets users keep their email private, and does not track for advertising; Sign in with Apple meets this. Framely offers Google and email codes without Sign in with Apple, so App Review may reject the iOS app on this point. Aakash accepted this risk on 2026-12-13 (D-14). If App Review rejects on 4.8, the choices are to add Sign in with Apple or to remove Google sign-in. Source: [App Review Guidelines 4.8](https://developer.apple.com/app-store/review/guidelines/).

## 10. Success criteria
- One account shows the same designs and photos on two phones within 5 seconds of a save.
- A save from an out-of-date copy shows the conflict message and never overwrites.
- No user data remains on the phone after sign-out except the AI model.
- Every forced failure (offline, expired sign-in, upload failure, AI model missing) shows its message and appears in the logs with the same reference id.
- A simple chat edit (move, delete, resize, swap) completes in under 5 s.
- Reading one photo takes under 10 s; a caption for up to 4 photos takes under 20 s.
- At least 90% of content references ("the beach photo") and simple commands are understood in testing.
- One-tap design with 10 photos completes on an iPhone 14 Plus without a memory crash.
- A design made on one iPhone opens and edits on another iPhone with the same account.
- Exports are 1080 px wide per slide and match the canvas.

## 11. Versions
| Version | Scope |
| --- | --- |
| v1 (this PRD) | Accounts, server storage, server-served content, on-device AI, everything in section 5 |
| v2 | Social connections, starting with Instagram: connect an account and post from Framely. OAuth tokens are stored only on the server, encrypted, in a `social_accounts` table; posting runs on the server. Instagram's current API rules are checked when v2 starts. |
| v3 | API-based AI providers alongside the on-device model, added as providers behind `AiService`. Calls go through Framely's server, which holds the provider keys and tracks usage; keys never go into the app. |
| v4 | Monetization: plans, subscriptions and entitlements. Not designed yet; the data model leaves room for these tables. |

## 12. Decisions

### Settled
| # | Decision |
| --- | --- |
| D-1 | Sign-in is required to use the app. |
| D-2 | No connection shows a clear full-screen offline message. No cached designs are shown offline. |
| D-4 | Framely's own API on Postgres and S3-compatible storage. Not Supabase. |
| D-6 | The AI model stays inside the app, so Framely installs and feels like one application. |
| D-9 | Build and test everything locally first. Hosting is decided after that, planned in Mumbai. |
| D-3 | Photos upload as the original with no limit for users; the server makes thumb, preview, large and original sizes (section 7.3). |
| D-5 | Every API call is logged with the fields and retention in section 7.6, shipped in batches to a separate log store. |
| D-7 | Photo metadata, including location, is kept as uploaded. |
| D-8 | Mobile only in v1, iPhone first. A web version is not part of v1; the web preview stays for development only. |
| D-14 | Sign-in by email one-time code or Google. No Sign in with Apple. The App Review risk this carries is accepted (section 9, Known risks). |
| D-15 | Crash reporting is Sentry, for the app and the API. Handled errors still go to the API's `/client/errors` and logs; Sentry gets crashes, uncaught errors, unexpected API errors and failed jobs, tagged with the request id. Only the account id is sent. Sentry's own data collection is switched off category by category, and the build fails if an SDK update adds one. Chosen as the most used crash service for React Native with first-party Expo support. |
| D-16 | Over-the-air updates through EAS Update: channels `development`, `staging` and `production`, checked on launch and used on the next start; `runtimeVersion` follows the app version so an update never reaches a build it doesn't fit. |
| D-17 | Hosting on AWS in Mumbai (`ap-south-1`), so data stays in India: ECS Fargate behind an HTTPS load balancer, RDS PostgreSQL (backups 14 days; prod Multi-AZ and deletion protection), private versioned S3 with server-side encryption, SES for email, Secrets Manager, CloudWatch Logs (90 days) and alarms. Infrastructure as code in `deploy/aws` (Terraform), deployed by GitHub Actions through OpenID Connect, staging on every green push to main and prod by hand with a reviewer. Fly.io was not chosen: it is consolidating regions in 2027. |
| D-18 | Google sign-in on iPhone with `@react-native-google-signin/google-signin`, the library Expo documents. The phone sends Google's ID token to the API, which checks it with Google; Google's own sign-in on the phone is ended at once. |
| D-19 | Test everything at no cost before paying for anything (Aakash, 2026-12-13): the local Docker stack on the Mac, a free Apple ID build on the iPhone, Google OAuth in Testing mode and Sentry's free plan. AWS hosting (D-17), a domain, EAS builds and updates (D-16) and the Apple Developer Program wait until testing is done. Not testable in this setup: hosting, real sign-in emails, over-the-air updates, push and app links. README, "Free test setup". |
| D-10 | Everything comes through the API, templates included. Designs on the current test phones are not kept: the new build does not read the old on-phone files, and test phones reinstall the app. |


### Deferred with Android
| # | Decision | Recommendation for when Android starts |
| --- | --- | --- |
| D-11 | Android AI model file | Start with the same Q4_K_M file on the CPU and measure speed on the reference Android phone. Only if it is too slow, add a Q4_0 file for Android so Adreno GPUs can run it. |
| D-12 | Android minimum | Android 10 or newer, arm64, 8 GB RAM, with lower-RAM phones excluded in the Play Console so nobody installs an app whose AI cannot run. |
| D-13 | Same person on iPhone and Android | Not needed: both sign-in methods resolve to the account by verified email (D-14), so the same person reaches the same account on any phone. |

## 13. Milestones
Current phase (D-19): all seven milestones are built; they are tested end to end on the free setup, and hosting follows when Aakash decides.

1. Foundations (done 2026-12-13; Mac check passed after the health-check fix): local stack with Docker Compose (API, Postgres, SeaweedFS, Mailpit, Loki, Alloy, Grafana), API skeleton (settings check, one log line per call, shared error shape, `/health`, `/ready`, `/docs`), CI with lint, typecheck, tests and secret scan.
2. Accounts (built 2026-12-13, Mac check pending): required sign-in by email one-time code or Google, sessions, secure token storage, devices list, sign-out, account deletion, and settings on the server. Built so far: everything on the API (Google included, tested with local keys) and email sign-in in the app. Google sign-in in the app built 2026-12-13 (D-18): the button shows once the build has a Google iOS client id. Data export moves to milestone 3, where there are designs and photos to export.
3. Designs and photos on the server, and Download my data (built 2026-12-13, Mac check pending): API, original upload with resume, photo sizes, image cache, sync across devices, conflict handling, delete with restore and cleanup. The app reads and writes only through the API. Built: all of it, plus Download my data, a 500 MB limit on the phone's photo cache, nightly removal of photos no design uses (a day after upload, so a design can still be saved), removal of a deleted account's files in storage, and row-level security in Postgres (done early, with milestone 6).
4. Remove on-phone storage (done 2026-12-13, Mac check pending): `designs.json`, `prefs.json`, the `photos/` folder, sample photos and designs, the second model folder, and the mock AI fallback. Done: all of them are gone; files an older build left in Documents are deleted at start; a missing or failed model shows AI_MODEL_MISSING or AI_MODEL_LOAD_FAILED in chat and in Make it for me. The sample pictures stay only as screen artwork (sign-in, onboarding, Home cards, template thumbnails) until milestone 5 serves that artwork as content.
5. Content from the server (built 2026-12-13 except over-the-air updates): content releases for templates, packs, themes, sizes, fonts, wording, AI prompts and feature flags; remove the hard-coded versions; over-the-air app updates. Built: content releases (`content_releases` table, publish script that uploads files and skips unchanged content, `GET /content` with the oldest app version, `GET /content/files/<hash>`) carrying templates, trend packs, size presets, text colours, feature flags, AI prompts and settings per model, the four text fonts, screen pictures, and the Home hero, intro and reminder wording. The app loads the release at start and on foreground, in memory only, caches fonts by hash, and has no built-in copies. Wording kept in the app on purpose: button labels and screen titles, and error messages (errors from the API already carry the server's wording; the offline and sign-in screens must work before any release loads). Over-the-air updates built 2026-12-13 (D-16): switched on by the EAS project id.
6. Errors, logs and AI (built 2026-12-13): shared error codes and error component, no hidden errors, API call logging, crash reporting, AI run records, AI results saved to the server, AI only when idle. Built: what the AI reads in a photo is saved once per photo on the server (`photo_annotations`, `PUT /photos/:id/annotation`, sync event `photo.annotated`), designs carry it from there and no longer store their own copy, and it is in Download my data (`photos.json`); AI run records (`POST /ai/runs`, `ai_runs` table, 90 days) with task, model, content version, time, tokens and outcome; error reports from the app (`POST /client/errors`, `client` log group) for errors with no screen to show them on; every other caught error is shown in the error component, and anything unexpected shows as `APP_ERROR` and is reported; photo reading waits for 3 seconds without a touch, stops on a touch and reads the photo again later, and frames show a spinner until read; the model unloads after 60 seconds without a request. Crash reporting built 2026-12-13 (D-15): on once the Sentry DSNs are set, then a new development build.
7. Performance and launch readiness: preview sizes everywhere, Home cards from thumbnails in recycled lists, only the icons used are imported; security review, restore test, privacy policy and labels; hosted `staging` and `prod`. Built so far: Home cards draw each photo's thumb size (384 px) and the editor downloads the preview (1440 px) only when a design is opened; Home's design grid is a recycled list; icons are imported one file each through `src/ui/icons.ts` (a lint rule keeps it so), which cut the iOS JavaScript bundle from 7.7 MB to 5.2 MB. Security review (cloud, 2026-12-13): security headers on every answer (HSTS when hosted), rate limits now also on design writes, row-level security, account files removed on deletion; backup restore test as `scripts/restore-test.sh` (passes locally). Privacy policy at `/privacy` and App Store labels (section 9), built 2026-12-13. Hosting for `staging` and `prod` built as Terraform with a deploy workflow (D-17), tested against a mocked AWS. Waiting on Aakash: the account values (AWS account and domain, Sentry, Google iOS client id, EAS project, operator name and privacy contact), then the first deploy and the iPhone checks.
