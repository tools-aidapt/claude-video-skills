---
name: walkthrough-video
description: Make a narrated product or solution walkthrough video of a web app, end to end, narrated in the Aidapt standard voice (Kokoro af_heart) or the user's cloned voice on request. Claude writes the script as a story file, then in parallel generates the voiceover (voice-clone skill) and drives the real app in Chrome to record each scene, then fits clips to the voice, adds exact zooms, notes, captions and ducked music in Remotion, and renders a draft and a final. Use when the user wants a demo, walkthrough, tutorial or "show the client how it works" video of an app we built, wants to turn an existing screen recording into a tighter narrated video, or says "make a video of this system". Not for talking-head reels (famous-reel-editor) or motion-graphics promos with no app footage (video-studio).
---

# walkthrough-video

One story file drives everything: what to say, what to click, where to zoom. Every decision below is
made already. Do not research tools, engines or settings; do not rewrite the engine scripts. Follow the
phases and stop at each **Gate** for the user's OK.

`ENG` = `~/.claude/skills/walkthrough-video/engine`. Run every script as `node "$ENG/<script>" "<project>"`.
`VC` = the `voice-clone` skill. Details of the story format: `references/story-format.md` (read it once
before writing the first story). Credits for borrowed ideas: `CREDITS.md`.

## Quality bar (hard rules)

The standard is the v2 reference demo (2026-12-10): the owner called v1 "garbage" and v2
"beautiful" with the same voice and script. Only the visuals changed. These never happen again:

1. No plain intro or text slides (a title, a line and a subtitle on a flat gradient). The intro is the motion intro.
2. No weak colours or fonts. The v2 visual system is the default: Plus Jakarta Sans, Inter, IBM Plex Sans Arabic, the animated backdrop.
3. No cut between pages without a transition. The viewer always knows where we are (breadcrumb) and where we go.
4. No crude phone mockup or transcript dump. A call is two realistic phones in a live call (`phones`).
5. Not too few moving screens, animations or zooms.
6. No drawing in the wrong place or on the wrong shape (a circle around a wide row).
7. No moment without an app screen where nothing moves. Every such moment is a motion scene.
8. No static value / ROI card. Value is acted out (`stack`, `value`, `beforeafter`, `dataflow`).
9. Never the format "one slide + soothing music + a person speaking".

And always:
- Something moves at every moment. Never more than 2.5 s with nothing moving (the timeline warns).
- 2 to 4 camera moves per 10 s of app footage (the timeline counts them per scene).
- A motion b-roll scene whenever there is no app screen. Never a plain text card.
- Real numbers only, and only as labels on moving objects. Never a number counting up on its own.
- Never slow the voice down. Keep its natural pace.
- **The voice never runs ahead of the picture.** Every app scene with narration has `sayAt` (one second-mark per
  line, in the joined clip) so a line starts only once its screen is visible. Check it on the stills, line by line.
- **No dead time.** Cut ChatGPT "thinking", page loads and idle scrolls with clip `parts` (jump cuts). A scene
  ends about 2 s after its last line; no silent stretch over ~4 s.
- **Dashboards on desktop, phones for phone moments.** Cards and dashboards are recorded on desktop (they are
  "tiny" on a phone); use phone clips only for push notifications and phone-only flows.
- **Story frame for AI-inside-the-tool demos:** people copy files into ChatGPT and paste answers back into their
  systems, and managers chase updates; putting the system inside ChatGPT removes the copying and the chasing.
  Do not pitch it as "your current tool looks bad".

## Fixed decisions

| Thing | Value |
|---|---|
| Capture | Playwright (`playwright-core`) driving installed Chrome, CDP screencast at 2x, fake cursor and click ripples, every step's box and time logged |
| Login | A saved Chrome profile per app. The **user** signs in once by hand (`login.mjs`). Claude never types a real password. Test/demo credentials for staging may sit in `<project>/.env` and are typed with `typeEnv` |
| Voice | **Default: Kokoro `af_heart`** (female), the Aidapt standard for all demo videos (set 2026-12-16). Local, free, seconds per line: `engine/voice-kokoro.py`. `voice: "clone"` (voice-clone skill, the user's own voice, ~1 min per line) only when asked. `voice: "none"` for captions only |
| Engine | Remotion 4 (installed in `ENG`), props from `build/timeline.json`, project folder is the public dir |
| Fit | Narration sets scene length. Clip sped up to 1.35x max (`maxSpeed`) or slowed to 0.85x, then holds its last frame |
| Look | The v2 visual system (`engine/src/motion/theme.ts`, `kit.tsx`): Plus Jakarta Sans display, Inter body, IBM Plex Sans Arabic in every stack; an animated backdrop (deep gradient, two drifting glows, dot grid, vignette); frosted glass cards; ease-out entrances. Colours from `brand` (preset `aidapt` by default, Aidapt Teal); `neutral` or a client `brand` override |
| Frame | App clips sit in a 1600x900 browser window on the backdrop (`frame`, default on), with a constant slow push-in so no app frame is still |
| Modules | `chapter` = numbered accent chip and name in the right of the browser bar, with a pulse when it starts. `crumb` = breadcrumb in the address bar ("Dashboard > Calls > Acme Trading"), parts slide in, last part bold. No floating "Part 2 of 7" box over the app |
| Transitions | Every app page swings in from the right in 3D (0.75 s) and leaves to the left (0.5 s), with a soft whoosh. A new chapter rises in from below instead, so the same move is not used on every cut |
| Zoom | `autoZoom` (default on): every click, hover and mark gets a camera move unless the step says `zoom: false` or the box is wider than 80% of the view. Scale from the box (1.25 to 1.9). Targets under 2.6 s apart pan across at zoom (no pumping back to 1x) |
| Motion b-roll | `motion` scenes from `engine/src/motion/scenes.tsx`: intro, hook, phones, value, stack, dataflow, beforeafter, steps, statement, chapter, outro. All prop-driven and timed to narration lines and cue words |
| Drawings | rough.js for the sketch style, exact geometry for clean, handwriting in Caveat. Shape rules: circle only for compact roundish things (aspect 1.7 or less, under 220 px), else box, or underline for thin text. Each drawing stays inside its element's on-screen window (until the next scroll, click, type, press or go) and the camera arrives with it. Drawn stroke by stroke at a steady speed, one at a time. The pen (marker or pencil riding the tip) is occasional: on by default only on whiteboards; on the app screen only where a draw sets `"pen": true` (use it 1 to 3 times per video, for the key moments). The pen sound plays once per scene, and only at sfx `lots`. Zoom with the video, fade after `hold` (3 s). Highlights and underlines hug the text, not the whole row |
| Whiteboard | `board` scenes: boxes, arrows, handwriting and pictures (any image sketched in as line art, then coloured) drawn one by one with the voice |
| Sound | Effects and two music beds are generated by `sound.py` (no licences, no downloads). Music ducks under the voice by itself. Own tracks: put the file in `assets/` |
| Captions | Plus Jakarta 40 px in a dark frosted pill, `dir="auto"` for Arabic. `sayAr` gives an Arabic caption per line while the voice stays English |
| Output | Stills sheet (`stills.mjs`), then draft 540p + contact sheet for review; final 1080p master at -14 LUFS + 720p share copy |
| Projects | `E:\Projects\Internal Projects\Video Studio\projects\YYYY-MM-DD-<name>\` (elsewhere: `./videos/`) |
| Speed (i7 laptop, CPU) | Record ~real time. Kokoro voice: ~1 s per line (50 lines in about a minute); clone ~1 min per line. Draft render ~4 min per video minute (measured), final ~2 to 3x the draft. An 8 min video: ~1 h voice (parallel with capture), ~30 min draft, ~1 h final |

## Step 0: check setup (one command)

```bash
ls "$ENG/node_modules/remotion" >/dev/null 2>&1 && echo ENGINE_OK || echo NO_ENGINE
```
`NO_ENGINE`: run `bash ~/.claude/skills/walkthrough-video/scripts/setup.sh` (npm install, ~3 min). For voice,
the `voice-clone` skill has its own Step 0. Optional proof the machine works: section "Self test".

## Phase 1: intake and script (Gate)

1. Ask only what is missing, in one message, with a default for each: audience; the one thing they must
   remember; length (default 4 to 6 min); voice (af_heart, default; clone on request) or none; brand (aidapt default); app URL
   and whether it is **staging/demo data** (required: recording clicks real buttons and saves real data);
   which login the app needs; claims that must not be made. Always also ask these three, as a quick pick:
   - **Background music:** none / `calm` (soft pad, default) / `focus` (darker pulse) / their own file
   - **Sound effects:** `none` / `few` (clicks, pen, pops; default) / `lots` (adds typing, zoom whooshes, label swishes, intro riser)
   - **Drawings on screen:** `sketch` (hand drawn, default) / `clean` (perfect shapes). Either can be mixed per drawing.
2. `node "$ENG/new-project.mjs" <name> --url <app url>` creates the folder, `story.json` and `brief.md`.
   Fill `brief.md`.
3. Scout the app before writing: open it (Playwright MCP or Claude in Chrome, read only) to learn the
   real screen names, buttons and a believable data story. Use the product's own words.
4. Plan the story in this shape (the starter `story.json` already has it):
   hook (motion `hook`) → the product in action (motion b-roll, such as `phones`, for anything off
   screen) → app scenes, each with a `crumb` → a real-proof moment if there is one (a real recording,
   a real call: see the real-audio line in `story-format.md`) → value acted out (`stack`, `value`,
   `beforeafter` or `dataflow`) → next steps (`steps`, or the roadmap inside `value`) → outro.
5. Write `story.json`: scenes in story order (one person's journey, not a feature tour). Each scene has
   `say` (1 to 4 lines, one or two short sentences each, written like a person talking) and `steps`.
   Every claim must be visible on screen in that scene. 5 to 8 min is about 40 to 60 lines.
   - **Mark up the screen like a presenter:** add `draw` to the step whose element the narration is about
     (circle, box, underline, arrow, highlight, check, cross, spotlight, with a 2 to 4 word handwritten
     `label`), timed with `atWord` to the spoken word. 1 or 2 drawings per scene; never two at once.
   - **Explain a concept by drawing it** (a process, how data flows, a warehouse layout): make a `board`
     scene: boxes, circles, arrows and handwriting drawn one by one as the voice explains. Use it for the
     "why" and "how it fits together"; use the real app for "what it does".
6. Show the user the narration as plain text, scene by scene, with what will be on screen. **Gate.**

## Phase 2: voice and capture in parallel (auto)

Start both as soon as the script is approved:

- **Voice:** `node "$ENG/prep-voice.mjs" <project>` writes `voice/script.txt`. Then
  `"$KOKORO_PY" -I "$ENG/voice-kokoro.py" <project>` (default voice af_heart; `--voice`, `--speed`, `--only 3,7 --force`).
  `KOKORO_PY` = a Python with `kokoro-onnx` and `soundfile` in its own venv (on the Aidapt laptop:
  `E:/Projects/voice-cloning/.venv-kokoro/Scripts/python.exe`; do not install it into the clone venv, it upgrades numpy).
  Models `kokoro-v1.0.onnx` + `voices-v1.0.bin` in `C:/models/kokoro` (or set `KOKORO_MODELS`).
  Respell acronyms in `story.speak` ("PEB": "P E B"). For the user's cloned voice instead: the voice-clone skill's
  Step 4 with `--file <project>/voice/script.txt --out <project>/voice` (no `--join`).
- **Apps inside ChatGPT (desktop):** drive chatgpt.com in Claude in Chrome and record the Chrome window with
  `ffmpeg -f gdigrab -offset_x X -offset_y Y -video_size WxH -i desktop ... raw/<name>.mkv` (mkv survives a hard stop).
  Bring Chrome to the front first and close windows that cover it. Claude in Chrome draws overlays ("started
  debugging" bar, "Claude is working here" badge, "Claude is active" pill over the message box, cursor labels):
  crop them out with `clip.crop` / ffmpeg crop to the chat column; the question still shows as the sent bubble.
  Then cut it into scenes with `clip.parts` and pin lines with `sayAt`.
  Tell the user the estimate (lines x 1 min). Add mispronounced words to `story.speak` (`"BA": "B A"`).
- **Login (only if `app.profile` is set and the profile does not exist):** ask the user to run, or run
  for them: `node "$ENG/login.mjs" <profile> <url>`. A Chrome window opens, **the user signs in and closes
  it**; the script confirms "LOGIN SAVED".
- **Capture:** `node "$ENG/record.mjs" <project>` (one browser session, one clip per scene into `raw/`).
  On failure it prints the scene, step and a screenshot path: fix that step's selector and rerun with
  `--only <scene>`. Use `--headed` to watch. Check one frame per scene with ffmpeg, not the whole clip.
- **Apps Playwright cannot reach** (desktop apps, or the user insists on Claude in Chrome): record the
  screen with `ffmpeg -f gdigrab -framerate 30 -i desktop -c:v libx264 -preset veryfast raw/<id>-screen.mp4`
  while driving, then use it as an external clip (below). Zooms are then added by hand with `zooms`.
- **Existing recordings** (an earlier walkthrough, OBS): set the scene's `clip` to `{file, in, out, zooms}`
  instead of `steps`. The timeline step cuts it. This is how to reuse a long recording in a short video.

Do not poll the voice run. Do not read wav files.

## Phase 3: timeline and draft (Gate)

```bash
node "$ENG/timeline.mjs" <project>      # prints each scene: length, clip speed, zooms, then WARN lines
node "$ENG/finish.mjs" <project> --draft
```
Fix every WARN that matters (stale or flagged voice clip: regenerate only that line with `--only N --force`;
clip much longer than its narration: add a line or trim steps; "nothing moves" or "camera moves": add
hover or mark steps on what the voice names; "drawing would land after the page moved": add a wait).

**Stills check before the draft** (this loop caught 4 layout bugs in v2):
```bash
node "$ENG/stills.mjs" <project>          # one still per scene line and per drawing -> out/stills-vN.jpg
```
Look at the sheet yourself. Check for: overlapping elements, cut-off or misplaced drawings, a circle on a
wide thing, a static backdrop, captions over content. Fix, rerun timeline + stills, then the draft:
```bash
node "$ENG/finish.mjs" <project> --draft
```
Look at `out/draft-vN-sheet.jpg` (24 tiles) yourself, then give the user the draft path to watch. Tell them
the draft is not loudness-normalised (about -28 dB mean), so turn the volume up; only the final is set to
-14 LUFS. Preview live if they want to tweak:
`cd "$ENG" && npx remotion studio src/index.ts --props=<project>/build/timeline.json --public-dir=<project> --port=3123 --no-open`.
The studio reads the props only at start: restart it after every `timeline.mjs` run.
**Gate:** the user watches the draft. Apply only the changes they name, re-run timeline + stills + draft.

## Phase 4: final (Gate before calling it final)

`node "$ENG/finish.mjs" <project> --final` gives `out/<name>-master.mp4` and `out/<name>-share.mp4`.
Report both paths and sizes. The user sends it; Claude never posts or emails it.

## Rules

1. Record against staging or demo data. If only a live system exists, tell the user which steps create
   real records and get a yes first. Never record real customer personal data.
2. Never type a real password, card or ID number. Login is the user's, once, in the saved profile.
   `typeEnv` is for test/demo accounts in `.env` only; never print `.env` values.
3. No invented numbers, outcomes or quotes. Say "demo data" on screen (`watermark`) when it is.
   No pricing. Claims about integrations say what is true today ("built to connect to", not "connected").
4. If the narration is the user's cloned voice for a client, mention once that it is AI generated so they
   can decide whether to disclose it.
5. Never overwrite renders (the scripts number them). Change only what feedback names.

## Self test (proves a machine is ready, ~10 min)

The self test story uses the v2 standard: motion intro, framed app scenes with `crumb`, `autoZoom`,
drawings, a `stack` value scene, a whiteboard and a motion outro.
```bash
P=<scratch folder>; mkdir -p "$P"; cp "$ENG/selftest/story.json" "$P/"
node "$ENG/selftest/serve.mjs" 4790 &          # sample app on 127.0.0.1:4790 (run in background)
node "$ENG/prep-voice.mjs" "$P"                  # then voice-clone speak.py --file $P/voice/script.txt --out $P/voice
node "$ENG/record.mjs" "$P" && node "$ENG/timeline.mjs" "$P" && node "$ENG/stills.mjs" "$P" && node "$ENG/finish.mjs" "$P" --draft
```
Pass: no errors, and the stills and contact sheets show no plain cards, no misplaced drawings and no static stretches.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Google Chrome not found` | Install Chrome or set `WT_CHROME` to chrome.exe |
| `Profile "x" not found` | Run `login.mjs x <url>`; the user signs in and closes the window |
| Recording shows a login page | Session expired: rerun `login.mjs` |
| Step times out | Selector wrong or page slow: check `raw/<scene>.error.png`, prefer `text=` or `role=` selectors, add `waitFor` |
| `Navigation left the allowed hosts` | The app redirected (SSO, other subdomain). Add that host to `app.allowHosts` only if it belongs to the app |
| Zoom points at the wrong place | The step's element is large (a whole card). Point the step at the smaller element, or set `zoom: 1.6` |
| Voice clip stale or flagged | `speak.py --file voice/script.txt --out voice --only N --force`, then timeline again |
| Render very slow | Close the emulator and heavy apps. Drafts are half size on purpose |
| Render fails on a path with a space ("Personal Claude") | Fixed in `finish.mjs` (paths are quoted). If you call `npx remotion` yourself, quote `--props` and `--public-dir` |
| `start` step error | `{ "start": true }` alone is an error. Put `start: true` on a real step (`waitFor`, `wait`) |
| A re-recorded scene opens in the wrong language or user | localStorage carries state between scenes. Reset off camera at the start of each scene, then `start: true` |
| Voice checker flags "A I" vs "AI", "Jon" vs "John" | False alarms from respellings and name spellings. Check `heard` in `voice/manifest.csv` before regenerating |
| Developer labels on screen ("Offline AI on this PC") | `app.hideText` or `app.css` in the story. The app is not changed |
| `sound.py failed` | Needs Python 3 as `python3` or `python` on PATH |
