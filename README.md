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
