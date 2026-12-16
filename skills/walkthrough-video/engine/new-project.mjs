// Creates a video project folder with a starter story.json.
// Usage: node new-project.mjs <name> [--dir <parent>] [--url <app url>]
import fs from "node:fs";
import path from "node:path";
import { die } from "./lib.mjs";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
if (!name) die("Usage: node new-project.mjs <name> [--dir <parent>] [--url <app url>]");
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const defaultParent = fs.existsSync("E:/Projects/Internal Projects/Video Studio") ? "E:/Projects/Internal Projects/Video Studio/projects" : path.join(process.cwd(), "videos");
const parent = opt("--dir", defaultParent);
const date = new Date().toISOString().slice(0, 10);
const dir = path.join(parent, `${date}-${name.replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}`);
if (fs.existsSync(dir)) die(`Already exists: ${dir}`);
for (const d of ["raw", "voice", "assets", "build", "out"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
// The v2 standard from the first draft: motion intro, a hook acted out, framed app scenes with a breadcrumb,
// autoZoom, value acted out, next steps and a motion outro. Replace every placeholder; delete what the story does not need.
const story = {
  name,
  title: "Title of the video",
  subtitle: "Who it is for, in one line",
  brand: { preset: "aidapt" },
  watermark: "Demo data",
  voice: "kokoro",
  music: "calm",
  sfx: "few",
  frame: true,
  autoZoom: true,
  maxSpeed: 1.35,
  app: { url: opt("--url", "http://localhost:5173"), profile: null, viewport: [1280, 720], allowHosts: [] },
  speak: {},
  intro: { type: "intro", seconds: 5, kicker: "Prepared for <client>", highlight: ["<word in the title>"] },
  scenes: [
    {
      id: "s1-hook",
      say: ["The problem, in the client's words.", "So here is how we solve it."],
      motion: { type: "hook", cues: { question: "problem" }, left: { label: "Your team" }, right: { label: "Your customers" }, question: "The question they ask", reveal: "Product name", revealSub: "A working demo" },
    },
    {
      id: "s2-first-screen",
      chapter: "The first screen",
      crumb: "App > First screen",
      say: ["One or two short sentences about what is on this screen."],
      steps: [{ go: "/" }, { wait: 1200, start: true }, { hover: "text=Something the voice names", wait: 1500 }],
    },
    {
      id: "s3-value",
      chapter: "What it changes",
      say: ["How the work is done today, by hand.", "Now the system does all of it, and people only handle the few that need them."],
      motion: { type: "stack", person: "Manager", reviewed: 3, flagged: 3, cues: { ai: "Now" } },
    },
    {
      id: "s4-next",
      chapter: "Next steps",
      say: ["First a test, then a pilot, then the whole team."],
      motion: { type: "steps", title: "Next steps", steps: ["Test it", "Pilot", "Roll out"], cues: { s1: "First", s2: "pilot", s3: "whole" } },
    },
  ],
  outroTitle: "Thank you",
  outroSub: "Looking forward to your feedback",
  outro: { type: "outro", seconds: 4.5 },
};
fs.writeFileSync(path.join(dir, "story.json"), JSON.stringify(story, null, 2));
fs.writeFileSync(path.join(dir, ".gitignore"), ".env\nraw/\nbuild/\nout/\n");
fs.writeFileSync(path.join(dir, "brief.md"), `# ${name}\n\n- Audience:\n- The one thing they must remember:\n- Length:\n- Voice: clone / none\n- Brand: aidapt / client / neutral\n- App URL and data: (staging or demo data only)\n- Must not claim:\n- Approvals: script ( ) draft ( ) final ( )\n`);
console.log(dir);
