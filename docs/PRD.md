# PRD: Framely - Offline Instagram Canvas Editor (v1)

Status: Approved to proceed. Open questions in section 9 are treated as confirmed.

## 1. Overview
Framely is an iPhone app (React Native, designed for the iPhone 14 Plus) for creating Instagram posts, images and stories. There is no login and no network. All data and the AI model live on the device, and the app ships as a single package. Users edit on a canvas by touch, or by chatting with an on-device vision-language model that understands the user's photos, e.g. "move the beach photo to the left", "delete the blurry one", "write a caption for these photos".

## 2. Goals
1. Create Instagram posts, images and stories.
2. Provide a canvas with built-in templates and a blank canvas.
3. Let users upload photos, then drag, drop, rearrange, resize, rotate and delete frames, and swap a frame's photo.
4. Let users make these edits by chatting with a local LLM.
5. Let the model understand the photos, so users can refer to them by what they show and get photo-aware captions.
6. Work 100% offline, with all data stored on the device.

## 3. Non-goals (v1)
- Login, cloud sync, analytics or any network call.
- Video and reels.
- Image generation or AI photo edits (background removal, filters via AI).
- Android.
- Direct posting to Instagram (users export or use the share sheet).

## 4. Target device and users
- iPhone 14 Plus (A15 chip, 6 GB RAM, 6.7" screen), portrait only.
- Casual users who want quick, good-looking Instagram content without a complex editor.

## 5. Features

### 5.1 Formats
| Format | Size |
|---|---|
| Post | 1080 x 1350 (4:5) |
| Square | 1080 x 1080 (1:1) |
| Story | 1080 x 1920 (9:16) |

### 5.2 Canvas and templates
- Start from a blank canvas or from a built-in template (about 10-15 photo-collage layouts per format).
- Templates are made of empty frames. Tapping a frame lets the user pick a photo from the gallery.
- Background colour setting.

### 5.3 Frame editing
- Add a photo as a new frame, or fill an empty frame.
- Drag to move; pinch or corner handles to resize; rotate handle or two-finger rotate.
- Delete frame; replace the frame's photo.
- Bring forward / send backward.
- Undo and redo.
- Optional: snap to guides and canvas edges.

### 5.4 Text
- Add and edit text boxes (font, size, colour, alignment). Text boxes move, resize, rotate and delete like frames.

### 5.5 Chat assistant (on-device LLM)
- A chat panel below or over the canvas.
- Supported intents in v1:
  - Move / reposition (e.g. "move frame 2 to the top right", "centre the first photo")
  - Resize / rotate
  - Delete
  - Swap or reorder frames
  - Apply a template or change layout (e.g. "make it a 3-photo grid")
  - Add or edit text
  - Write a caption and suggest hashtags, based on what the photos show plus any description the user gives
  - Refer to photos by their content (e.g. "swap the sunset and the group photo", "make the dog photo bigger")
  - Describe or suggest (e.g. "which photo should be the cover?", "arrange these by colour")
- The model reads photos but does not edit pixels. It converts the request into structured commands (see section 6).
- Every chat edit can be undone.
- If a request is not understood, the assistant says so and suggests an example.

### 5.6 Photo understanding
- When a photo is added, the model analyses it once in the background and stores a short description, tags (people, place, objects, mood) and dominant colours with the project.
- These descriptions go into the canvas snapshot, so normal chat edits stay fast and do not re-read the images.
- For captions and "look at the photos" requests, the model reads the images again directly.
- A frame shows a small spinner until its photo is analysed; chat still works meanwhile, using frame numbers.
- All analysis runs on the device; images and descriptions never leave it.

### 5.7 Projects and storage
- Auto-save designs locally; a "My Designs" screen to open, duplicate and delete.
- Nothing leaves the device.

### 5.8 Export
- Export PNG or JPG at full resolution (1080 px wide) to the Photos library.
- iOS share sheet.

### 5.9 One-tap "Make it for me"
- Pick 5 to 10 photos and tap once. The on-device AI chooses the layout, the photo order (strongest photo in the largest slot), a caption and hashtags, using the stored photo descriptions.
- The result opens as a normal design: everything stays editable, and one Undo returns to the photos as placed before the AI arranged them.
- The caption and hashtags are kept with the design and shown on Export, ready to copy into Instagram.
- Works without the model too (built-in rules choose a layout and caption), so it is never a dead button.

### 5.10 Seamless carousels
- A carousel is one wide design that spans 2 to 10 slides, each 1080 × 1350 (4:5) or 1080 × 1080 (1:1).
- Photos and text can cross slide edges; the editor shows the slide edges as guides, snaps to them, and has a slide strip to jump between slides.
- Export cuts the design into one image per slide, perfectly aligned, saved in order (or shared together), so the swipe-through looks continuous on Instagram.
- Carousel templates include layouts that cross the seams.

### 5.11 Photo dump generator
- "Make a photo dump from my weekend" (in chat, or from the home screen) builds a trendy collage: loose, slightly tilted prints on a paper background with a small date title.
- Photo sources: this weekend, the last 7 days, this month (read from the photo library by date, with permission), or photos the person picks.
- Up to 10 photos, spread across the period; the person can swap or add any photo afterwards. One Undo removes the dump.

## 6. Chat-to-canvas design
1. The app sends the model a compact JSON snapshot of the canvas (frame ids, position, size, rotation, order, text, and each photo's stored description and tags) and the user's message. Images are attached only for caption and describe requests.
2. The LLM replies with a list of commands from a fixed set, e.g. `move`, `resize`, `rotate`, `delete`, `swap`, `reorder`, `apply_template`, `add_text`, `set_caption`.
3. The app validates the commands against a schema, rejects unknown or out-of-range ones, applies them, and records them as one undo step.
4. Caption requests return plain text that the user can edit, copy or insert as a text box.

## 7. Technical approach
| Area | Choice |
|---|---|
| App | React Native + TypeScript |
| Canvas and gestures | `react-native-skia`, Gesture Handler, Reanimated |
| On-device model | One small vision-language model, 4-bit quantized GGUF (Qwen3-VL 2B class; SmolVLM2 2.2B or SmolVLM 500M as fallbacks), plus its vision projector (mmproj), via `llama.rn` multimodal support (`initMultimodal`). The same model handles text commands and images. Bundled in the app (~1.5-2 GB total). |
| Logic layer ("backend") | TypeScript module inside the app: project model, command executor, LLM wrapper. Python is not used (see section 9, Q1). |
| Storage | SQLite or MMKV for project JSON; images in the app file sandbox |
| Export | Skia offscreen render, saved to Photos |
| Build | Xcode / EAS Build (needs a Mac or cloud iOS build) |

Notes:
- Model size is chosen to fit the iPhone 14 Plus memory budget and keep replies to a few seconds.
- Peak memory with the vision projector loaded is roughly 2.5-3.5 GB. The app uses Apple's Increased Memory Limit and Extended Virtual Addressing entitlements, loads the projector only while analysing photos or writing captions, and releases it afterwards.
- Images are downscaled before analysis to keep vision encoding to a few seconds per photo.
- Photo analysis is queued in the background and limited to one photo at a time.
- Constrained decoding (JSON grammar) is used so the model returns valid commands.

### 7.1 Architecture: the AI is its own service

The app is split so that changing the model never touches the editing logic.

| Layer | Folder | What it owns | Knows about the model? |
|---|---|---|---|
| Core ("backend") | `src/core` | Project model, command schema and validation, executor, undo/redo, chat flow | No. It only knows the `AiService` interface (`src/core/ai.ts`). |
| AI service | `src/ai` | Which model runs, `llama.rn` calls, prompts, JSON schema for constrained output, loading and unloading, memory handling | Yes, and nothing else does. |
| UI | `src/ui`, `App.tsx` | Skia canvas, gestures, toolbar, chat panel | No. Touch edits and chat both go through core as commands. |

- `AiService` has four methods: `parseCommands(snapshot, message)`, `describePhoto(uri)`, `writeCaption(photoUris, prompt)` and `dispose()`. Whatever it returns is treated as untrusted and validated by core before anything changes.
- All model settings live in one file, `src/ai/config.ts`: model file, quantization, context size, vision projector, image token cap, temperature.
- Providers live in `src/ai/providers/`: `llama.ts` (on-device) and `mock.ts` (rule-based, no model; used by the web preview, tests and UI work).
- To change the model: edit `config.ts`. To change the runtime (for example Core ML or MLX): add a provider in `src/ai/providers/` and pick it in `src/ai/index.ts`. Core and UI do not change.

## 8. Success criteria
- Works fully in airplane mode; no network permission or calls.
- A simple chat edit (move, delete, resize, swap) completes in under ~5 s.
- Analysing one photo takes under ~10 s in the background; a photo-aware caption for up to 4 photos takes under ~20 s.
- At least 90% of content references ("the beach photo") pick the right frame in testing.
- At least 90% of simple commands are understood in testing.
- Exports are 1080 px wide and match the on-screen canvas.
- Installed size under ~2.5 GB; no crashes from memory pressure on iPhone 14 Plus.

## 9. Open questions and assumptions
| # | Question | Assumption until answered |
|---|---|---|
| 1 | Python backend? On-device LLMs on iOS run through native code, and embedding Python adds size, complexity and App Store risk. | Replace with a TypeScript logic layer inside the app. |
| 2 | Are Post, Square and Story enough formats? | Yes. |
| 3 | Should the model understand photos? | Yes, in v1: a small on-device vision-language model (section 5.6). |
| 4 | Is a ~1-2 GB app download acceptable? | Yes. |
| 5 | iOS builds need a Mac/Xcode or EAS Build. | Code written here, built and tested on a Mac or EAS. |

## 10. Milestones
1. Project setup and canvas with frames (move, resize, rotate, delete, replace photo).
2. Templates, text, undo/redo, auto-save, My Designs.
3. Export to Photos and share.
4. On-device model integration, command executor and background photo analysis.
5. Chat UI, photo-aware captions and content references, polish and testing on iPhone 14 Plus.

## 11. Next sprint
Agreed plan for the next sprint. Not built yet. Everything stays offline, with no server and no account, and every template stays free.

**Growth loops**
- **"Made with Framely" label.** An optional switch at export, off by default. It gives no reward, and nothing is locked or unlocked by it. A subscription or one-time purchase is a possible future decision and is out of scope here.
- **Share layout** (replaces the earlier "shareable templates" and "remix" ideas). A "Share layout" button on the person's own designs, including edited templates, shares a link through the iOS share sheet. The link carries the layout itself (frame positions, sizes, rotation, text, fonts, colours, background), with no photos. No server is involved. Framely decodes the link on the phone and opens the layout ready for the person's own photos. Friends without the app land on a simple static "Get Framely" page with an App Store link. No QR code for now.

**Reasons to come back**
- **Trend packs** (Diwali, Holi, New Year, Valentine's, "year in photos" and so on). Bundled in the app ahead of time, each one hidden until its date, then shown in a "Trending" row on Home and announced by a local notification (no server). Each app update adds the next few months of packs. Past packs move to a "Seasonal" section. All free.
- **Monthly recap.** Built automatically on the morning of the 1st for the previous month, reusing the photo dump engine (5.11). 9:16 story by default, with an option to switch to post size. A local reminder is on by default and easy to turn off.
- **Before and after reveal.** A one-tap "Export as reveal video", about 6 seconds at 30 fps. Elements come in step by step on a timeline built from the design's layers, using motion presets defined in code (shrink to frame, slide in, drop in, write on). Frames are drawn with the same canvas renderer and encoded to MP4 on the phone with AVFoundation. No music, so people add trending sounds on Instagram. This is Framely's first video export.

**Privacy as the pitch**
- Lead App Store screenshots and copy with "Your photos never leave your phone": no account, no upload, the AI runs on the iPhone.

## 12. Future (later)
More templates and fonts, stickers, filters, Android, optional cloud backup.
