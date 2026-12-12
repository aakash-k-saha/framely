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
