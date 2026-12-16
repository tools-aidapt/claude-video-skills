# story.json format

The `//` comments below explain each field. A real story.json is plain JSON with no comments.
A complete working example: `engine/selftest/story.json`.

```json
{
  "name": "field-tracker-demo",              // used for output file names
  "title": "BA Tracker",                   // the intro's kinetic title
  "subtitle": "One sale, from the shop counter to the dashboard",
  "brand": { "preset": "aidapt" },         // or "neutral", or override: accent, accent2, warm, bg, bg2, text, muted, label, logo ("assets/logo.png")
  "watermark": "Demo data",                // small label bottom left, "" for none
  "voice": "kokoro",                       // default: Kokoro af_heart (engine/voice-kokoro.py). "clone" = voice-clone skill. "none" = captions only, timing estimated at 150 words a minute
  "captions": true,
  "music": "calm",                         // "calm" | "focus" (generated beds) | "assets/track.mp3" | "none". Ducked under the voice
  "musicVolume": 0.22, "musicDuck": 0.07,  // optional fine tuning
  "sfx": "few",                            // "none" | "few" | "lots"
  "drawStyle": "sketch",                   // "sketch" (hand drawn) | "clean" (perfect shapes); each draw can override
  "pen": "marker",                         // pen on whiteboards: "marker" | "pencil" | "none". On the app screen only where draw.pen is true
  "maxSpeed": 1.35, "maxZoom": 1.9,       // 1.35 is the default; 1.6 looks rushed and breaks sync with real audio
  "frame": true,                           // default true: app clips sit in a browser window with breadcrumb, chapter chip and page moves
  "autoZoom": true,                        // default true: every click, hover and mark gets a camera move (step "zoom": false opts out)
  "speak": { "BA": "B A", "Acmeco": "Ack me co" },  // respellings for the voice only; captions keep the real word
  "app": {
    "url": "https://staging.example.com",  // base for every "go"
    "profile": "tracker-console",             // saved login (login.mjs). null = fresh browser, no login
    "viewport": [1280, 720],               // 16:9 desktop. A phone app: [390, 844] (framed on the backdrop)
    "allowHosts": [],                       // extra hosts the app may redirect to
    "timeoutMs": 15000,
    "css": "#debug-badge{visibility:hidden!important}", // optional: CSS injected on camera
    "hideText": ["Offline AI on this PC"]  // optional: hide any leaf element whose text starts with one of these (dev labels). The app is not changed
  },
  "scenes": [ ... ],
  "outroTitle": "Thank you", "outroSub": "Looking forward to your feedback",
  "intro": { "type": "intro", "seconds": 5, "kicker": "Prepared for Acme", "highlight": ["Tracker"], "subtitle": "..." }, // false = none
  "outro": { "type": "outro", "seconds": 4.5, "cta": "Book a pilot" },  // false = none
  "chapterCards": false,                   // default: chapters show in the browser bar (numbered chip), no pause. true = a short motion chapter opener
  "tagPosition": "top-left"                // where that label sits: top-left, top-right, bottom-left (pick the corner the app leaves empty)
}
```

## A scene

```json
{
  "id": "s3-mary-review",                  // letters, digits, - and _. Clip = raw/<id>.mp4
  "chapter": "Mary checks it",             // optional: starts a module. Numbered chip in the browser bar; the window rises in from below
  "crumb": "Console > Review queue > Sam Okoro", // where we are: shown in the address bar, last part bold. Put it on every app scene
  "say": ["Remember the receipts the A I was not sure about?", "They land here, in Mary's review queue."],
  "sayAr": ["...", "..."],                 // optional: an Arabic caption per say line; the voice stays in English
  "steps": [
    { "go": "/console/review" },           // first go happens off camera, so the clip opens on a loaded page
    { "waitFor": "text=Review queue" },
    { "click": "text=Sam Okoro", "zoom": true, "note": "Claimed 520, receipt says 400" },
    { "scroll": 400 },
    { "hover": "role=button[name='Approve']", "wait": 1500 }
  ]
}
```

Keep every scene independent: start it with a `go`, so one scene can be re-recorded with `--only`.
The browser keeps localStorage from scene to scene, so reset app state off camera at the start of
each scene (language back to English, "Viewing as" back to the default: `click #viewer`, `press Home`,
`press Enter`), then put `"start": true` on the next real step.

## Steps

| Step | Does | Options |
|---|---|---|
| `{ "go": "/path" }` | Open a page (relative to app.url) | `until`: load, domcontentloaded, networkidle (default) |
| `{ "click": sel }` | Glide the cursor, ripple, click | |
| `{ "hover": sel }` | Glide and rest on an element | |
| `{ "type": sel, "text": "..." }` | Click a field and type | `delay` ms per key, `clear: false` |
| `{ "typeEnv": sel, "env": "APP_PIN" }` | Type a value from `<project>/.env` (test accounts only) | |
| `{ "press": "Enter" }` | Key press | |
| `{ "scroll": 500 }` | Smooth scroll by pixels | `ms` |
| `{ "scrollTo": sel }` | Smooth scroll an element near the top | `offset` |
| `{ "waitFor": sel }` | Wait until visible (logs its box) | `timeoutMs` |
| `{ "wait": 1500 }` | Pause on screen | |
| `{ "start": true, ... }` | Marks where filming starts; earlier steps are off camera. Put it on a real step (`{ "waitFor": "...", "start": true }`); a step with only `start` is an error | |

| `{ "mark": sel, "draw": ... }` | Draw over an element without touching it (no cursor move) | |

Every step also takes: `label` (name in logs), `wait`/`after` (ms to stay after it, default 600), `ms`
(cursor travel time), `zoom` (`true` or a scale like `1.6`), `note` (short label in a sketched box),
`draw` (below).

## Drawing on the screen

`"draw": "circle"` or a full object on any step that targets an element:

```json
{ "click": "text=Sam Okoro", "draw": { "shape": "circle", "label": "over-claimed", "atWord": "Sam", "style": "sketch", "hold": 3 } }
{ "mark": "text=Need review", "draw": { "shape": "arrow", "to": "text=Approve", "label": "then here" } }
```

| shape | What it draws |
|---|---|
| `circle` | Loose oval around the element, overshooting its start like a hand |
| `box` | Rectangle around it (sketchy or rounded) |
| `underline` | Line under it |
| `arrow` | Curved arrow to the element from its side; with `to`: from this element to another one |
| `highlight` | Translucent highlighter stroke across it (yellow unless `color`) |
| `check` / `cross` | Tick or cross beside it |
| `spotlight` | Dims everything else |

Shape rules (applied by the timeline, so a wrong request is fixed for you): a circle only goes around
something compact and roundish (width/height 1.7 or less and under 220 px: an avatar, an icon, a short
number). A requested circle on a wide element becomes a box, or an underline if it is a thin line of
text. With no shape: a box for cards and rows, an underline for thin wide text.

Timing window: a drawing must be shown while its element is still on screen, so it is kept between its
step and the next `scroll`, `click`, `ready`, `type`, `press` or `go`. If its `atWord` falls outside that
window it is drawn at its step and the timeline prints a WARN (add a `wait` to the step, or pick an
earlier word). `hold` is cut so the drawing ends before the page moves. The camera arrives at the element
when its drawing starts.

Options: `pen` (`true` = show the pen drawing this one; keep it for 1 to 3 key moments per video),
`label` (handwritten, 2 to 4 words), `atWord` (start when this word of the scene's narration is
spoken; otherwise at the step), `style` (`sketch` / `clean`), `color` (default brand accent), `hold`
(seconds on screen, default 3). Drawings are part of the video layer, so they follow zooms.

Selectors are Playwright selectors: `text=Save sale`, `role=button[name='Save']`, `#id`, `.class`,
`[data-testid=x]`. Prefer visible text or role; they survive redesigns.

How many zooms: with `autoZoom` every click, hover and mark is a target (aim for 2 to 4 camera moves per
10 s); `zoom: 1.6` sets a scale, `zoom: false` skips one. Close targets (under 2.6 s apart) pan across at
zoom instead of pumping back to 1x. Notes: 2 to 5 words.

## A scene from existing footage

```json
{
  "id": "s5-placements",
  "say": ["She clicks a shop and the system suggests who should take it."],
  "clip": {
    "file": "C:/Users/me/Downloads/old-walkthrough.webm",
    "in": 854.0, "out": 892.5,
    "zooms": [{ "t": 6.2, "box": [1210, 380, 260, 90], "note": "Adds 8.5 km", "scale": 1.6 }]
  }
}
```
`in`/`out` are seconds in the source, `zooms[].t` is seconds after `in`, and `box` is
`[x, y, width, height]` in the source video's pixels. A contact sheet helps find them:
`ffmpeg -ss <in> -to <out> -i <file> -vf fps=1,scale=480:-2,tile=6x4 sheet.jpg`.

### Jump cuts and voice sync (use these on every recorded ChatGPT scene)

```json
{
  "id": "d2-holdup",
  "say": ["Who is holding things up?", "Contracts is the bottleneck, with three of six."],
  "sayAt": [0.3, 4.5],
  "clip": { "file": "raw/desk1c.mp4", "parts": [[137, 150], [164, 170]], "crop": [1300, 900, 340, 110],
            "zooms": [{ "t": 5, "box": [240, 100, 820, 420], "scale": 1.35 }] }
}
```
- `parts`: source ranges `[in, out]` joined in order with hard cuts. Use it to drop ChatGPT "thinking", page
  loads and idle time. `zooms[].t` and `sayAt` count in the **joined** clip.
- `crop`: `[w, h, x, y]` in source pixels, applied before joining (removes browser overlays).
- `sayAt`: one number per `say` line, the second in the joined clip where that line's screen is visible. A line
  never starts before it; the clip then plays at `clipRate` (default 1) instead of being stretched to the voice,
  and the scene lasts until the clip ends. The timeline warns if a line starts more than 2 s late (the previous
  line is too long). Without `sayAt`, lines run back to back from the scene start and the clip is sped up or
  slowed to fit: fine for short single-screen scenes, but it is how voice ends up ahead of the picture.
- Pick `parts` and `sayAt` from a contact sheet with real timestamps:
  `ffmpeg -i <file> -vf "fps=1/3,scale=240:-2,drawtext=text='%{pts\:flt\:0}':x=4:y=4:fontsize=18:fontcolor=white:box=1:boxcolor=black,tile=10x8" sheet-%d.jpg`
  then confirm each cut point with single frames (`-ss <t> -frames:v 1`).

## A whiteboard scene (explain by drawing)

```json
{
  "id": "s4-warehouse",
  "chapter": "How stock moves",
  "say": ["Goods arrive at receiving, get put away in a bin, and are picked when an order comes in."],
  "board": {
    "title": "Stock flow",
    "paper": "light",
    "items": [
      { "node": "rcv", "label": "Receiving", "x": 0.18, "y": 0.5, "atWord": "receiving" },
      { "node": "bin", "label": "Bin A-12", "x": 0.5, "y": 0.5, "shape": "pill", "atWord": "put away" },
      { "arrow": ["rcv", "bin"], "label": "scan" },
      { "node": "pick", "label": "Picking", "x": 0.82, "y": 0.5, "shape": "circle", "atWord": "picked" },
      { "arrow": ["bin", "pick"] },
      { "circle": "bin", "atWord": "bin" },
      { "text": "every move is scanned", "x": 0.36, "y": 0.8 }
    ]
  }
}
```
Items are drawn strictly one after another (each waits for the previous one to finish), with one pen
on the tip:
- `node`: box, `circle` or `pill`. `x`, `y` are 0 to 1 across the frame (centre). Default 440 x 180 px.
- `arrow`: between two nodes, always after both are drawn.
- `circle`: around a node (ember colour), to point at it.
- `text`: handwriting written left to right, the pen riding the line. `size` default 70.
- `image`: a picture (`assets/icon.png`, a logo, a screenshot, a photo) sketched in as line art row by
  row, then coloured in. `w` is its width as 0 to 1 of the frame. Takes ~4 s. White or plain
  backgrounds work best. This is the free b-roll method: any picture becomes a drawing.

Layout: keep everything between `y` 0.18 and 0.78, so the title (top left) and captions (bottom) stay
clear. 3 to 6 items per board; one board per idea. Without `atWord`, items are spread evenly over the
narration. A board needs about 1.3 s of narration per item; the timeline warns when it is too short.
`paper`: `light` (dotted paper) or `dark` (brand background). `style`: `sketch` or `clean`.

## A motion scene (b-roll: anything with no app screen)

Never a text card. Give the scene `say` and a `motion` object instead of `steps`. The scene gets the
narration's length (or `minSeconds`), each narration line's start time (`beats`), and `cues`: named
moments at spoken words (`"cues": { "ai": "Now" }` = when "Now" is said). All other keys are props.
Every text and number comes from props; a number is shown only when you give it (no invented figures).
Colours: `accent`, `accent2`, `warm`, `alert`, `good` or a hex value.

| type | Acts out | Props | Cues |
|---|---|---|---|
| `hook` | Two groups linked by call arcs, a question card, then the blur-and-reveal of the product | `left`/`right` `{ count?, label }`, `question`, `question2`, `reveal`, `revealSub`, `revealIcon`, `revealHighlight[]` | `question`; line 2 = reveal |
| `phones` | App drops onto a phone and installs, a second phone rings, live call with timer, REC badge and voice bars, the recording flies to a "new call" card, notification | `appName`, `customer`, `customerShort`, `customerNumber`, `customerInitial`, `rep`, `repInitial`, `repRole`, `caller`, `callerSub`, `callLength`, `heads[3]`, `highlight[]`, `toastTitle`, `toastSub`, `cardTitle`, `receivedLabel` | lines 1, 2, 3 = install, call, sent |
| `value` | Three glass cards land on cue words (voice bars and a checklist; a quoted promise stamped; a person with stars filling and a trend line), then they lift and a roadmap draws | `titles[3]`, `checklist[]`, `promise`, `promiseAr`, `stamp`, `coachName`, `coachSub`, `steps[3]`, `stepIcons[3]`, `stepsLabel` | `c1` `c2` `c3` (cards), `s2` `s3` (steps); line 2 = roadmap |
| `stack` | ROI: a pile of work deals onto a desk, a person reviews a few by hand while a clock spins, then AI flips every card to a score, sorts them and tags the few to act on | `total` (cards, default 40), `reviewed` (3), `flagged` (3), `person`, `icon`, `ai`, `flagLabel`, `reviewedLabel`, `before`, `after` (result labels, only real numbers) | `ai` (default line 2) |
| `dataflow` | Items stream from a source through a hub (pulse on each pass) into bins with filling bars | `title`, `source { label, icon }`, `hub { label, icon }`, `bins [{ label, icon, color, value? }]`, `count` | |
| `beforeafter` | The old way vs the new way, a split handle sweeps across with one overshoot, then settles in the middle | `before { title, items[] }`, `after { title, items[] }` | `after` (default line 2) |
| `steps` | A roadmap or process: the line grows, a dot travels, each step pops on its word | `title`, `steps[]` (strings or `{ title, sub, icon }`), `highlight[]` | `s1` .. `sN` |
| `statement` | Kinetic headline per narration line beside an orbit of icon chips (the default for a scene with nothing else) | `lines[]`, `kicker`, `highlight[]`, `icons[]`, `icon` | |
| `intro` / `outro` / `chapter` | Used by `story.intro`, `story.outro`, `chapterCards` | intro: `kicker`, `highlight[]`, `subtitle`, `cards [{ icon, title, sub, color }]` (else abstract UI fragments); outro: `cta` | |

Icons: phone, user, users, check, x, shield, mic, chart, star, alert, rocket, plug, phoneTest, sparkle,
headset, wave, cloud, clock, doc, bolt, database, mail, calendar, flag, search.

Example (a value scene with its roadmap):

```json
{
  "id": "s8-next",
  "chapter": "Next step",
  "say": [
    "So every call is heard, every promise is checked, and every salesperson gets better.",
    "As a next step, we would like to test it on one of your company phones, and connect it to your CRM.",
    "Then a pilot with one sales team."
  ],
  "motion": {
    "type": "value",
    "cues": { "c1": "heard", "c2": "checked", "c3": "better", "s2": "CRM", "s3": "pilot" },
    "promise": "I can give you a discount on this, I promise.",
    "coachName": "Sam",
    "steps": ["Test on your company phone", "Connect your CRM", "Pilot with one team"]
  }
}
```

A motion or board scene ignores any old recording in `raw/`.

## A scene with no footage and no motion type

Give it `say` (and optional `lines`, short headlines one per say line). It renders as a `statement`
motion scene. `"card": "Text"` still works and becomes that scene's one headline.

## A real-audio line (a real call snippet)

Write a placeholder line in `say` (for example `"[call audio]"`), generate the voice, then replace that
line's wav in `voice/` with the real audio (keep the TTS file as a backup in `assets/`). Its `sayAr`
line (or a caption you write) is the caption of the real audio. Do not regenerate that line.
