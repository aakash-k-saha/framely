# Framely

Offline Instagram canvas editor for iPhone, with an on-device AI assistant. See [docs/PRD.md](docs/PRD.md).

## Layout

- `src/core`: the "backend": project model, commands, validation, executor, undo. Knows only the `AiService` interface.
- `src/ai`: the AI service. Model settings in `src/ai/config.ts`; providers in `src/ai/providers/` (`llama.ts` on device, `mock.ts` for web and tests).
- `src/ui`, `App.tsx`: Skia canvas, gestures, toolbar and chat.

## Commands

```bash
npm install
npm test             # unit tests for core and the mock assistant
npm run typecheck
npm run web:build    # web preview in dist/ (uses the mock assistant)
npx expo start       # dev server; the iPhone needs a development build (EAS), not Expo Go
```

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
The AI model is optional: without `./models` the app uses its built-in rules, and a model can be copied into the
app's Documents/models folder with Finder later, with no rebuild.

```bash
npm install
npx expo prebuild --platform ios --clean
npx expo run:ios --device --configuration Release
```
