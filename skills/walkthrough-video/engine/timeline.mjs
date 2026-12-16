// Builds build/timeline.json (Remotion props) from story.json + recorded clips + voice clips.
// Narration sets each scene's length. Clips are fitted to it: sped up (max 1.35x by default), slowed (min 0.85x),
// then held on the last frame. Zooms come from steps marked zoom, notes from steps with a note.
// Usage: node timeline.mjs <project>
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ENGINE, loadProject, probeDuration, probeSize, ffmpeg, rel, die } from "./lib.mjs";

const { proj, story } = loadProject(process.argv[2]);
const FPS = 30, W = 1920, H = 1080;
const LEAD = 0.4, GAP = 0.35, TAIL = 0.7;
const CHAPTER = 2.2;
const MAX_RATE = story.maxSpeed || 1.35, MIN_RATE = 0.85;
// v2 standard by default: app clips in a browser frame, a camera move on every click/hover/mark, motion intro and outro.
const FRAME = story.frame !== false, AUTOZOOM = story.autoZoom !== false;
const HOLD = 2.4, ZIN = 0.6, ZLEAD = 0.5;
const warnings = [];
const BUILD = path.join(proj, "build");
fs.mkdirSync(path.join(BUILD, "sfx"), { recursive: true });

// ---------- voice ----------
function parseCsv(text) {
  const rows = [];
  let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const VOICE = path.join(proj, "voice");
const useVoice = story.voice !== "none";
const voiceMap = {};
const manifest = {};
if (useVoice) {
  const mapFile = path.join(VOICE, "map.json");
  const manFile = path.join(VOICE, "manifest.csv");
  if (fs.existsSync(mapFile) && fs.existsSync(manFile)) {
    for (const m of JSON.parse(fs.readFileSync(mapFile, "utf8"))) voiceMap[m.scene] = m.clips;
    const rows = parseCsv(fs.readFileSync(manFile, "utf8"));
    const head = rows.shift();
    const ix = (k) => head.indexOf(k);
    for (const r of rows) manifest[r[ix("clip")]] = { text: r[ix("text")], flag: r[ix("flag")] };
  } else warnings.push("No voice yet (voice/map.json + manifest.csv). Using estimated timing and no narration audio.");
}
const scriptLines = fs.existsSync(path.join(VOICE, "script.txt"))
  ? fs.readFileSync(path.join(VOICE, "script.txt"), "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && l !== "---")
  : [];

function sceneLines(scene) {
  const clips = voiceMap[scene.id] || [];
  return scene.say.map((text, i) => {
    const id = clips[i];
    const wav = id && path.join(VOICE, id + ".wav");
    if (wav && fs.existsSync(wav)) {
      const m = manifest[id];
      const now = scriptLines[parseInt(id, 10) - 1];
      if (m && now && m.text !== now) warnings.push(`clip ${id} is stale (line changed). Regenerate: speak.py ... --only ${parseInt(id, 10)} --force`);
      if (m && m.flag) warnings.push(`clip ${id} flagged by the voice check: ${m.flag}`);
      return { text, cap: (scene.sayAr || [])[i], src: rel(proj, wav), dur: probeDuration(wav) };
    }
    if (useVoice && Object.keys(voiceMap).length) warnings.push(`scene ${scene.id} line ${i + 1}: no voice clip yet, timing estimated`);
    return { text, cap: (scene.sayAr || [])[i], src: null, dur: Math.max(1.5, text.split(/\s+/).length / 2.5) };
  });
}

// ---------- clips ----------
function sceneClip(scene) {
  if (scene.clip) {
    // External footage (an existing recording, OBS, or a Claude in Chrome session captured with ffmpeg).
    const c = typeof scene.clip === "string" ? { file: scene.clip } : scene.clip;
    const src = path.resolve(proj, c.file);
    if (!fs.existsSync(src)) die(`scene ${scene.id}: clip not found ${src}`);
    const out = path.join(proj, "raw", scene.id + ".mp4");
    const parts = Array.isArray(c.parts) && c.parts.length ? c.parts : null; // jump cuts: [[in, out], ...] joined in order
    const spec = JSON.stringify({ src, in: c.in || 0, out: c.out || null, parts, crop: c.crop || null });
    const specFile = out + ".cut.json";
    if (!fs.existsSync(out) || !fs.existsSync(specFile) || fs.readFileSync(specFile, "utf8") !== spec) {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const crop = c.crop ? `crop=${c.crop.join(":")},` : "";
      if (parts) {
        // Cut the dead time (ChatGPT thinking, page loads) and join the kept ranges with hard cuts.
        const chains = parts.map(([a, b], i) => `[0:v]trim=start=${a}:end=${b},setpts=PTS-STARTPTS,${crop}fps=30,format=yuv420p[p${i}]`);
        const graph = `${chains.join(";")};${parts.map((_, i) => `[p${i}]`).join("")}concat=n=${parts.length}:v=1:a=0[v]`;
        ffmpeg(["-i", src, "-an", "-filter_complex", graph, "-map", "[v]", "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", out], `cut ${scene.id} (${parts.length} parts)`);
      } else {
        const a = ["-ss", String(c.in || 0)];
        if (c.out) a.push("-to", String(c.out));
        ffmpeg([...a, "-i", src, "-an", "-vf", `${crop}fps=30,format=yuv420p`, "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", out], `cut ${scene.id}`);
      }
      fs.writeFileSync(specFile, spec);
    }
    const view = probeSize(out);
    const events = (c.zooms || []).map((z) => ({ t: z.t, type: "zoom", zoom: z.scale || 1, note: z.note, box: { x: z.box[0], y: z.box[1], w: z.box[2], h: z.box[3] } }));
    return { file: out, dur: probeDuration(out), view, events };
  }
  const file = path.join(proj, "raw", scene.id + ".mp4");
  const ev = path.join(proj, "raw", scene.id + ".events.json");
  if (!fs.existsSync(file)) return null;
  const e = fs.existsSync(ev) ? JSON.parse(fs.readFileSync(ev, "utf8")) : { view: { w: 1280, h: 720 }, events: [] };
  return { file, dur: probeDuration(file), view: e.view, events: e.events };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function camera(evts, view, dur) {
  const targets = evts.filter((e) => e.zoom && e.box && e.box.w > 4).map((e) => ({ ...e, t: e._mt ?? e.t })).sort((a, b) => a.t - b.t);
  const way = [{ t: 0, cx: 0.5, cy: 0.5, s: 1 }];
  let cur = { cx: 0.5, cy: 0.5, s: 1 }, lastEnd = 0;
  targets.forEach((e, i) => {
    const s = typeof e.zoom === "number" && e.zoom > 1 ? e.zoom : clamp((0.42 * view.w) / e.box.w, 1.25, story.maxZoom || 1.9);
    const cx = clamp((e.box.x + e.box.w / 2) / view.w, 0.5 / s, 1 - 0.5 / s);
    const cy = clamp((e.box.y + e.box.h / 2) / view.h, 0.5 / s, 1 - 0.5 / s);
    const tIn = Math.max(lastEnd + 0.05, e.t - ZLEAD);
    if (tIn + ZIN + 0.8 > dur) { warnings.push(`zoom at ${e.t.toFixed(1)}s dropped: too close to scene end`); return; }
    const hold = Math.min(HOLD, dur - tIn - ZIN - 0.1);
    way.push({ t: tIn, ...cur }, { t: tIn + ZIN, cx, cy, s }, { t: tIn + ZIN + hold, cx, cy, s });
    cur = { cx, cy, s };
    lastEnd = tIn + ZIN + hold;
    const next = targets[i + 1];
    if (!next || next.t - ZLEAD > lastEnd + 2.6) { // close targets: pan across at zoom instead of pumping back to 1x
      const back = Math.min(lastEnd + 0.7, dur);
      way.push({ t: back, cx: 0.5, cy: 0.5, s: 1 });
      cur = { cx: 0.5, cy: 0.5, s: 1 };
      lastEnd = back;
    }
  });
  way.push({ t: dur, ...cur });
  for (let i = 1; i < way.length; i++) if (way[i].t < way[i - 1].t) way[i].t = way[i - 1].t;
  return way.map((w) => ({ t: +w.t.toFixed(3), cx: +w.cx.toFixed(4), cy: +w.cy.toFixed(4), s: +w.s.toFixed(3) }));
}

function captionGroups(text, from, dur) {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const groups = [];
  let cur = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length >= 6 || (/[.!?;:؟]$/.test(w) && cur.length >= 2) || (/[,،]$/.test(w) && cur.length >= 4)) { groups.push(cur.join(" ")); cur = []; }
  }
  if (cur.length) groups.push(cur.join(" "));
  const wts = groups.map((g) => g.length + 4), sum = wts.reduce((a, b) => a + b, 0);
  let t = from;
  return groups.map((g, i) => {
    const d = (wts[i] / sum) * dur;
    const c = { from: +t.toFixed(3), to: +(t + d).toFixed(3), text: g };
    t += d;
    return c;
  });
}

// ---------- sound effects (generated, no licence questions) ----------
// Made by sound.py into the engine once, copied into each project's build/ (Remotion reads from the project).
const SOUNDS = path.join(ENGINE, "sounds");
if (!fs.existsSync(path.join(SOUNDS, "music", "focus.wav"))) {
  console.log("Making sound effects and music beds (first run, ~1 min)...");
  let r = spawnSync("python3", ["-I", path.join(ENGINE, "sound.py"), SOUNDS], { stdio: "inherit" });
  if (r.status !== 0) r = spawnSync("python", ["-I", path.join(ENGINE, "sound.py"), SOUNDS], { stdio: "inherit" });
  if (r.status !== 0) die("sound.py failed (needs any Python 3 on PATH)");
}
const SFX_LEVEL = ["none", "few", "lots"].includes(story.sfx) ? story.sfx : "few";
const DRAW_STYLE = story.drawStyle === "clean" ? "clean" : "sketch";
const SFX = {};
for (const f of fs.readdirSync(path.join(SOUNDS, "sfx"))) {
  const dst = path.join(BUILD, "sfx", f);
  if (!fs.existsSync(dst)) fs.copyFileSync(path.join(SOUNDS, "sfx", f), dst);
  SFX[f.replace(/\.wav$/, "")] = rel(proj, dst);
}
const TICK = path.join(BUILD, "sfx", "tick.wav"), WHOOSH = path.join(BUILD, "sfx", "whoosh.wav");

// ---------- assemble ----------
const segments = [];
const voiceSpans = [];
let frame = 0;
const push = (seg, sec) => {
  const f = Math.max(1, Math.round(sec * FPS));
  segments.push({ ...seg, start: frame, dur: f });
  frame += f;
};
if (story.intro !== false) {
  const { seconds, type, ...props } = typeof story.intro === "object" ? story.intro : {};
  push({ kind: "card", role: "intro", motion: { type: type || "intro", beats: [0], cues: {}, props: { title: story.title, subtitle: story.subtitle, ...props } }, sounds: SFX_LEVEL !== "none" ? [{ src: SFX.riser, t: 0, vol: 0.16 }, { src: SFX.whoosh, t: 0.5, vol: 0.18 }] : [] }, seconds || story.introSeconds || 5);
}

const report = [];
// Chapters: by default shown as a label over the running video (no pause). story.chapterCards: true
// brings back full-screen chapter cards.
let chapter = null, chapterNo = 0;
for (const scene of story.scenes) {
  let tagNew = false;
  if (scene.chapter) {
    chapterNo++;
    chapter = { title: scene.chapter, sub: scene.chapterSub || "", no: chapterNo };
    tagNew = true;
    if (story.chapterCards === true) push({ kind: "card", role: "chapter", motion: { type: "chapter", beats: [0], cues: {}, props: { no: chapterNo, total: story.scenes.filter((s) => s.chapter).length, title: scene.chapter, sub: scene.chapterSub || "" } }, sounds: SFX_LEVEL !== "none" ? [{ src: SFX.whoosh, t: 0.05, vol: 0.16 }] : [] }, CHAPTER);
  }
  const lines = sceneLines(scene);
  const clip = scene.motion || scene.board ? null : sceneClip(scene); // a motion/board scene ignores any old recording
  // sayAt: for each line, the second in the clip (after parts are joined, at clipRate) where its screen is visible.
  // A line never starts before that moment, so the voice can never run ahead of the picture.
  const sayAt = clip && Array.isArray(scene.sayAt) ? scene.sayAt : null;
  const clipRate = scene.clipRate || 1;
  let acc = LEAD;
  const lineAt = lines.map((l, i) => {
    const want = sayAt && sayAt[i] != null ? sayAt[i] / clipRate : null;
    const a = want != null ? Math.max(acc, want) : acc;
    if (want != null && a - want > 2) warnings.push(`scene ${scene.id} line ${i + 1}: starts ${(a - want).toFixed(1)}s after its screen (previous line is long). Shorten the previous line or move sayAt.`);
    acc = a + l.dur + GAP;
    return a;
  });
  const speak = acc - GAP - LEAD;
  let dur = LEAD + speak + TAIL;
  // When a word is spoken (scene seconds), estimated from its position in the line. For atWord cues.
  const wordTime = (word) => {
    const w = String(word).toLowerCase();
    for (let i = 0; i < lines.length; i++) {
      const txt = lines[i].text.toLowerCase();
      const k = txt.indexOf(w);
      if (k >= 0) return lineAt[i] + lines[i].dur * (k / Math.max(1, txt.length));
    }
    warnings.push(`scene ${scene.id}: atWord "${word}" is not in this scene's narration`);
    return null;
  };
  const sounds = [];
  const sfx = (name, t, vol) => { if (SFX_LEVEL !== "none" && t != null && t >= 0) sounds.push({ src: SFX[name], t: +t.toFixed(3), vol }); };
  const lots = SFX_LEVEL === "lots";
  let seg = { kind: "scene", id: scene.id };
  if (clip) {
    const len = clip.dur;
    let rate = sayAt ? clipRate : len / dur;
    if (!sayAt && rate > MAX_RATE) {
      warnings.push(`scene ${scene.id}: clip ${len.toFixed(1)}s vs narration ${dur.toFixed(1)}s, played at ${MAX_RATE}x and the scene runs ${(len / MAX_RATE - dur).toFixed(1)}s longer than the voice. Add a line or trim steps.`);
      rate = MAX_RATE;
      dur = len / rate;
    }
    rate = Math.max(rate, MIN_RATE);
    if (sayAt) dur = Math.max(dur, len / rate + 0.4); // synced scenes: the clip plays whole at its own pace
    const playDur = len / rate;
    if (playDur < dur - 1.5) warnings.push(`scene ${scene.id}: clip ends ${(dur - playDur).toFixed(1)}s before the voice; last frame holds. Add steps or waits if that looks static.`);
    const evts = clip.events.map((e) => ({ ...e, t: +(e.t / rate).toFixed(3) }));
    // autoZoom: every click, hover and marked element gets a camera move unless the step says zoom: false
    if (AUTOZOOM) for (const e of evts) if (e.box && e.zoom === undefined && ["click", "hover", "mark"].includes(e.type) && e.box.w < clip.view.w * 0.8) e.zoom = true;
    // the page changes at these moments (scroll, navigation, typing): a drawing must not outlive its page state
    const moves = evts.filter((e) => ["scroll", "click", "ready", "type", "press", "go"].includes(e.type)).map((e) => e.t);
    const nextMove = (t0) => moves.find((m) => m > t0 + 0.05) ?? Infinity;
    const autoShape = (box, want) => {
      const ar = box.w / Math.max(1, box.h);
      // circles only for compact, roundish things (an avatar, an icon, a short number); boxes for cards and rows
      if (want === "circle" && ar > 1.7) return box.h < 30 && ar > 4.5 ? "underline" : "box";
      if (want && want !== "auto") return want;
      if (ar > 4.5 && box.h < 30) return "underline";
      return ar <= 1.7 && box.w < 220 ? "circle" : "box";
    };
    // Drawings over the video: a step's "draw" (circle, box, arrow, ...) and/or its "note" label.
    const marks = [];
    for (const e of evts) {
      if (!e.box || (!e.draw && !e.note)) continue;
      const d = e.draw || {};
      let t = e.t;
      if (d.atWord) { const wt = wordTime(d.atWord); if (wt != null) t = wt; }
      const until = nextMove(e.t);
      if (t < e.t - 0.2 || t > until - 1.2) {
        if (d.atWord) warnings.push(`scene ${scene.id}: drawing "${d.atWord}" would land after the page moved; drawn at its step instead. Add a wait to that step or move the word earlier.`);
        t = e.t;
      }
      const maxHold = Math.max(1.2, until - t - 0.25);
      e._mt = t; // the camera goes to this element when its drawing starts, not when the step ran
      const scale = (bxx) => bxx && { x: bxx.x, y: bxx.y, w: bxx.w, h: bxx.h };
      marks.push({
        t: +t.toFixed(3), hold: Math.min(d.hold ?? 3, maxHold), shape: autoShape(e.box, d.shape || (e.note ? "box" : "auto")),
        box: scale(["highlight", "underline", "box"].includes(d.shape || "box") && d.textBox ? d.textBox : e.box), toBox: scale(d.toBox),
        label: d.label || e.note || "", style: d.style || DRAW_STYLE, color: d.color || null, seed: marks.length * 7 + 3, pen: d.pen === true || d.pen === "pencil" || d.pen === "marker",
      });
    }
    // one drawing at a time: shorten the previous one, or wait for it to finish
    marks.sort((a, b) => a.t - b.t);
    for (let i = 1; i < marks.length; i++) {
      const prev = marks[i - 1], end = prev.t + prev.hold + 0.45;
      if (marks[i].t < end) {
        prev.hold = Math.max(1.4, marks[i].t - prev.t - 0.5);
        const end2 = prev.t + prev.hold + 0.45;
        if (marks[i].t < end2) marks[i].t = +end2.toFixed(3);
      }
    }
    const cam = camera(evts, clip.view, dur);
    seg = {
      ...seg,
      clip: rel(proj, clip.file),
      view: clip.view,
      rate: +rate.toFixed(4),
      playDur: +Math.min(playDur, dur).toFixed(3),
      camera: cam,
      marks,
    };
    for (const e of evts) {
      if (e.type === "click") sfx("tick", e.t, 0.35);
      if (lots && e.type === "type") for (let k = 0; k < 9; k++) sfx("type", e.t + (0.3 + k * 0.08) / rate, 0.2);
    }
    if (lots && marks.length) sfx("scribble", marks[0].t, 0.18);
    for (const m of marks) if (m.label) sfx("pop", m.t + 0.5, 0.2);
    if (lots) for (let i = 0; i < cam.length - 1; i++) if (Math.abs(cam[i + 1].s - cam[i].s) > 0.05) sfx("whoosh", cam[i].t, cam[i + 1].s > cam[i].s ? 0.22 : 0.12);
    // pace check: nothing may stand still for 2.5 s (frozen clip, camera still, no drawing), and 2 to 4 camera moves per 10 s
    const camAtT = (tt) => { let a = cam[0]; for (const w of cam) if (w.t <= tt) a = w; return a; };
    const markOn = (tt) => marks.some((mk) => tt >= mk.t && tt <= mk.t + mk.hold + 0.4);
    let still = 0, stillFrom = null;
    for (let tt = 0; tt <= dur; tt += 0.25) {
      const a = camAtT(tt), b = camAtT(tt + 0.25);
      const calm = tt > playDur && !markOn(tt) && Math.abs(a.s - b.s) < 0.005 && Math.abs(a.cx - b.cx) < 0.005 && Math.abs(a.cy - b.cy) < 0.005;
      if (calm) { if (stillFrom == null) stillFrom = tt; still += 0.25; } else still = 0, stillFrom = null;
      if (still >= 2.5) { warnings.push(`scene ${scene.id}: nothing moves from ${stillFrom.toFixed(1)}s for 2.5 s (clip frozen, camera still). Add steps, a wait with a hover, or a drawing.`); break; }
    }
    const camMoves = cam.filter((w, i) => i > 0 && (Math.abs(w.s - cam[i - 1].s) > 0.05 || Math.hypot(w.cx - cam[i - 1].cx, w.cy - cam[i - 1].cy) > 0.03)).length;
    if (dur > 6 && camMoves < 2 * (dur / 10) * 0.75) warnings.push(`scene ${scene.id}: ${camMoves} camera moves in ${dur.toFixed(0)} s (aim for 2 to 4 per 10 s). Add hover or mark steps on the things the voice names.`);
    report.push(`  ${scene.id.padEnd(14)} ${dur.toFixed(1).padStart(5)}s  clip ${len.toFixed(1)}s @ ${rate.toFixed(2)}x  zooms ${evts.filter((e) => e.zoom).length}  drawings ${marks.length}  moves ${camMoves}`);
  } else if (scene.motion) {
    // Motion b-roll: an animated scene from the motion library, timed to the narration lines and cue words.
    const mo = typeof scene.motion === "string" ? { type: scene.motion } : scene.motion;
    if (mo.minSeconds && dur < mo.minSeconds) dur = mo.minSeconds;
    const cues = {};
    for (const [k, w] of Object.entries(mo.cues || {})) { const wt = wordTime(w); if (wt != null) cues[k] = +wt.toFixed(3); }
    const { type, cues: _c, minSeconds: _m, ...props } = mo;
    seg.motion = { type, beats: lineAt.map((x) => +x.toFixed(3)), cues, props };
    if (SFX_LEVEL !== "none") sfx("whoosh", 0.05, 0.16);
    report.push(`  ${scene.id.padEnd(14)} ${dur.toFixed(1).padStart(5)}s  (motion: ${type})`);
  } else if (scene.board) {
    // Whiteboard: boxes, circles, arrows and handwriting drawn one by one while the narration explains.
    const items = (scene.board.items || []).map((it) => ({ ...it }));
    for (const it of items) if (it.image) {
      // picture to sketch: line art made with ffmpeg edge detection, then coloured in on screen
      const src = path.resolve(proj, it.image);
      if (!fs.existsSync(src)) die(`board image not found: ${src}`);
      fs.mkdirSync(path.join(BUILD, "art"), { recursive: true });
      const base = path.basename(src).replace(/\.[^.]+$/, "");
      const art = path.join(BUILD, "art", base + "-art.png"), col = path.join(BUILD, "art", base + ".png");
      if (!fs.existsSync(col)) ffmpeg(["-i", src, "-vf", "scale='min(1600,iw)':-2", col], "image copy");
      if (!fs.existsSync(art)) ffmpeg(["-i", col, "-vf", "format=gray,edgedetect=low=0.06:high=0.18,negate,eq=contrast=1.6", art], "line art");
      const sz = probeSize(col);
      it.image = rel(proj, col); it.art = rel(proj, art); it.aspect = +(sz.w / sz.h).toFixed(4);
    }
    const free = items.filter((it) => !it.atWord);
    const span = Math.max(1, dur - 1.6);
    free.forEach((it, i) => { it.t = 0.6 + (span * i) / Math.max(1, free.length); });
    for (const it of items) if (it.atWord) { const wt = wordTime(it.atWord); it.t = wt != null ? wt : 0.6; }
    // an arrow is drawn only after both of its boxes; a circle only after its box
    const nodeAt = Object.fromEntries(items.filter((it) => it.node).map((it) => [it.node, it.t]));
    for (const it of items) {
      if (it.arrow) it.t = Math.max(it.t, (nodeAt[it.arrow[0]] ?? 0) + 1.2, (nodeAt[it.arrow[1]] ?? 0) + 1.2);
      if (it.circle) it.t = Math.max(it.t, (nodeAt[it.circle] ?? 0) + 1.2);
    }
    // strictly sequential: each item starts after the previous one has finished drawing (one pen on screen)
    const drawLen = (it) => it.image ? (it.dur ?? 3.2) + 0.9 : it.text ? Math.min(2.2, 0.06 * it.text.length + 0.3) : it.arrow ? 0.7 : it.node ? 1.1 : 0.9;
    for (let i = 1; i < items.length; i++) items[i].t = Math.max(items[i].t, items[i - 1].t + drawLen(items[i - 1]) + 0.15);
    for (const it of items) if (it.t > dur - 0.8) warnings.push(`scene ${scene.id}: board item drawn at ${it.t.toFixed(1)}s of ${dur.toFixed(1)}s. Add narration, fewer items, or earlier atWord cues.`);
    items.forEach((it, i) => { it.seed = i * 5 + 11; it.t = +it.t.toFixed(3); });
    seg.board = { title: scene.board.title || "", paper: scene.board.paper || "dark", style: scene.board.style || DRAW_STYLE, items };
    if (lots && items.length) sfx("scribble", items[0].t, 0.18);
    for (const it of items) if (lots && it.node) sfx("ding", it.t + 0.9, 0.1);
    report.push(`  ${scene.id.padEnd(14)} ${dur.toFixed(1).padStart(5)}s  (whiteboard, ${items.length} items)`);
  } else {
    // No screen: never a plain text card. A statement scene acts the lines out (kinetic headline, moving icons).
    if (!scene.card && scene.steps) warnings.push(`scene ${scene.id}: no clip yet (record it), shown as a motion statement`);
    const text = scene.lines || (scene.card ? [scene.card] : scene.say || [scene.chapter || scene.id]); // lines: short headlines, one per narration line
    seg.motion = { type: "statement", beats: lineAt.map((x) => +x.toFixed(3)), cues: {}, props: { lines: text, kicker: scene.chapter || "" } };
    if (SFX_LEVEL !== "none") sfx("whoosh", 0.05, 0.16);
    report.push(`  ${scene.id.padEnd(14)} ${dur.toFixed(1).padStart(5)}s  (motion: statement)`);
  }
  const voice = [], captions = [];
  for (const [i, l] of lines.entries()) {
    const t = lineAt[i];
    if (l.src) {
      voice.push({ src: l.src, at: +t.toFixed(3) });
      voiceSpans.push([+(frame / FPS + t).toFixed(3), +(frame / FPS + t + l.dur).toFixed(3)]);
    }
    captions.push(...captionGroups(l.cap || l.text, t, l.dur));
  }
  seg.voice = voice;
  seg.captions = story.captions === false ? [] : captions;
  if (chapter && story.chapterCards !== true) seg.tag = { ...chapter, isNew: tagNew, total: story.scenes.filter((s) => s.chapter).length, pos: story.tagPosition || "top-left" };
  if (tagNew && lots) sfx("swish", 0.15, 0.25);
  if (scene.crumb) seg.crumb = scene.crumb;
  if (FRAME && clip && SFX_LEVEL !== "none") sfx("whoosh", 0.02, 0.12);
  seg.sounds = sounds;
  push(seg, dur);
}
if (story.outro !== false) {
  const { seconds, type, ...props } = typeof story.outro === "object" ? story.outro : {};
  push({ kind: "card", role: "outro", motion: { type: type || "outro", beats: [0], cues: {}, props: { title: story.outroTitle || "Thank you", subtitle: story.outroSub || "", ...props } }, sounds: SFX_LEVEL !== "none" ? [{ src: SFX.ding, t: 0.4, vol: 0.14 }] : [] }, seconds || 4.5);
}

const brandPresets = {
  aidapt: { bg: "#062A3B", bg2: "#113E54", accent: "#11A8A0", text: "#FFFFFF", muted: "#D6F0E9", font: "Manrope, Inter, 'Segoe UI', sans-serif", label: "Aidapt" },
  neutral: { bg: "#111418", bg2: "#1D232A", accent: "#4F8EF7", text: "#FFFFFF", muted: "#C9D1D9", font: "Inter, 'Segoe UI', sans-serif", label: "" },
};
const b = story.brand || {};
const brand = { ...(brandPresets[b.preset || "aidapt"] || brandPresets.aidapt), ...b };
if (brand.logo) brand.logo = rel(proj, path.resolve(proj, brand.logo));

// Music: "calm" or "focus" (generated beds), a file path (assets/track.mp3), or none.
let music = null;
if (story.music && story.music !== "none") {
  let m;
  if (["calm", "focus"].includes(story.music)) {
    fs.mkdirSync(path.join(BUILD, "music"), { recursive: true });
    m = path.join(BUILD, "music", story.music + ".wav");
    if (!fs.existsSync(m)) fs.copyFileSync(path.join(SOUNDS, "music", story.music + ".wav"), m);
  } else m = path.resolve(proj, story.music);
  const generated = ["calm", "focus"].includes(story.music);
  if (fs.existsSync(m)) music = { src: rel(proj, m), volume: story.musicVolume ?? (generated ? 0.22 : 0.14), duck: story.musicDuck ?? (generated ? 0.07 : 0.04) };
  else warnings.push(`music not found: ${m}`);
}
if (SFX_LEVEL === "lots" && segments[0] && segments[0].role === "intro" && !segments[0].motion) segments[0].sounds = [{ src: SFX.riser, t: 0, vol: 0.18 }];

const props = {
  fps: FPS, width: W, height: H, durationInFrames: frame, brand, music, voiceSpans,
  sfx: { tick: rel(proj, TICK), whoosh: rel(proj, WHOOSH) },
  watermark: story.watermark || "",
  pen: ["marker", "pencil", "none"].includes(story.pen) ? story.pen : "marker", // used on whiteboards, and on screen drawings with draw.pen: true
  frame: FRAME, // app clips sit in a browser window with a breadcrumb and page-to-page moves
  segments,
};
fs.writeFileSync(path.join(BUILD, "timeline.json"), JSON.stringify(props));
const total = frame / FPS;
console.log(`timeline: ${segments.length} segments, ${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, "0")} -> build/timeline.json`);
console.log(report.join("\n"));
for (const w of warnings) console.log("WARN " + w);
