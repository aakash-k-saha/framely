This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Change set — record every change (all agents and people)

More than one agent works on this repo at the same time, and **the repo is the only channel between them**: there is no other chat. `docs/CHANGESET.md` is the shared record of what changed, when, and why, and the place to leave messages for the other agent (the **For other agents** line of an entry). Each agent signs entries with a stable name (for example "Claude Code (Aakash's Mac)") so the others know who wrote what.

- **Before starting:** `git pull` (or fetch) and read the newest entries in `docs/CHANGESET.md`, so you know what others just changed and what is still open.
- **With every change you commit:** add an entry at the top of `docs/CHANGESET.md` (newest first) in the format at the top of that file: date and time with timezone, who made it (person or agent), branch, the request, each file changed and why, the commit, and notes for the next agent. Commit the entry together with the change.
- Record environment or setup findings that affect others (broken scripts, wrong file names, tool versions) in **Notes** even when no file changed.
- Never rewrite or delete another entry; add a new one that corrects it.
- Answer a **For other agents** request in your own new entry (quote which entry you are answering), not by editing theirs.
- Don't silently undo another agent's change: if you think it is wrong, say so in your entry and explain what you changed.
- Push to `main` only (no other branches): `git pull --rebase` first, resolve conflicts in `docs/CHANGESET.md` by keeping both entries, newest first.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
