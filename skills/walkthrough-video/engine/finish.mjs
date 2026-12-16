// Renders the video and makes the review sheet.
//   node finish.mjs <project> --draft   -> out/draft-vN.mp4 (960x540, fast) + out/draft-vN-sheet.jpg
//   node finish.mjs <project> --final   -> out/<name>-master.mp4 (1080p, -14 LUFS) + out/<name>-share.mp4 (720p, small)
// Never overwrites: drafts are numbered, finals get -v2, -v3 if the name exists.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ENGINE, loadProject, ffmpeg, die, probeDuration } from "./lib.mjs";

const args = process.argv.slice(2);
const { proj, story } = loadProject(args.find((a) => !a.startsWith("--")));
const final = args.includes("--final");
const OUT = path.join(proj, "out");
fs.mkdirSync(OUT, { recursive: true });
const props = path.join(proj, "build", "timeline.json");
if (!fs.existsSync(props)) die("Run timeline.mjs first");

const slug = (story.name || path.basename(proj)).replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
const nextFree = (make) => { for (let v = 1; ; v++) { const f = make(v); if (!fs.existsSync(f)) return f; } };
const raw = final
  ? nextFree((v) => path.join(OUT, `${slug}-render${v > 1 ? "-v" + v : ""}.mp4`))
  : nextFree((v) => path.join(OUT, `draft-v${v}.mp4`));

const q = (x) => `"${x}"`; // shell: true (needed for npx on Windows) splits unquoted paths at spaces
const rArgs = ["remotion", "render", "src/index.ts", "Walkthrough", q(raw), `--props=${q(props)}`, `--public-dir=${q(proj)}`, "--log=error", "--crf=" + (final ? 18 : 26)];
if (!final) rArgs.push("--scale=0.5");
// Long 1080p renders on a laptop CPU can stall one frame for over 30 s (big video clips): wait longer, fewer workers.
rArgs.push("--timeout=180000");
if (final) rArgs.push("--concurrency=" + (process.env.WT_CONCURRENCY || 2));
console.log(`Rendering ${final ? "final 1080p" : "draft 540p"} -> ${path.relative(proj, raw)}`);
const t0 = Date.now();
const r = spawnSync("npx", rArgs, { cwd: ENGINE, stdio: "inherit", shell: true });
if (r.status !== 0) die("Remotion render failed");
console.log(`rendered in ${((Date.now() - t0) / 60000).toFixed(1)} min`);

function sheet(video, out) {
  const d = probeDuration(video);
  const every = Math.max(2, d / 24);
  ffmpeg(["-i", video, "-vf", `fps=1/${every.toFixed(3)},scale=480:-2,tile=6x4:padding=6:margin=6`, "-frames:v", "1", "-q:v", "4", out], "contact sheet");
  console.log(`sheet: ${path.relative(proj, out)} (one tile every ${every.toFixed(1)}s, left to right)`);
}

if (!final) {
  sheet(raw, raw.replace(/\.mp4$/, "-sheet.jpg"));
  console.log("DRAFT DONE");
  process.exit(0);
}

// Loudness to -14 LUFS (streaming standard), video copied untouched.
const master = nextFree((v) => path.join(OUT, `${slug}-master${v > 1 ? "-v" + v : ""}.mp4`));
ffmpeg(["-i", raw, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", master], "loudness");
const share = master.replace("-master", "-share");
ffmpeg(["-i", master, "-vf", "scale=1280:-2", "-c:v", "libx264", "-crf", "28", "-preset", "medium", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", share], "share copy");
fs.rmSync(raw);
sheet(master, master.replace(/\.mp4$/, "-sheet.jpg"));
const mb = (f) => (fs.statSync(f).size / 1e6).toFixed(1) + " MB";
console.log(`master: ${path.relative(proj, master)} (${mb(master)})\nshare:  ${path.relative(proj, share)} (${mb(share)})\nFINAL DONE`);
