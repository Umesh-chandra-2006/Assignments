// Plays clips into Chrome's real speech recognition through the app's own
// listen() function, and compares what came back with what was said.
// Run: node evaluation/audio/recognise.js human|tts
import { readFile, writeFile } from "node:fs/promises";
import { openPage, startApp, sleep } from "./chrome.js";

const DIR = "evaluation/audio";
const kind = process.argv[2];
const clips = JSON.parse(await readFile(`${DIR}/${kind === "human" ? "human-clips" : "answers"}.json`, "utf8"));

const words = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
const lettersOnly = (text) => words(text).join("");

// Word error rate: edits needed to turn one text into the other / words expected.
function wordErrorRate(expected, heard) {
  const a = words(expected), b = words(heard);
  let row = b.map((_, i) => i + 1);
  row.unshift(0);
  a.forEach((word, i) => {
    const next = [i + 1];
    b.forEach((other, j) => next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (word === other ? 0 : 1))));
    row = next;
  });
  return Number((row.at(-1) / a.length).toFixed(2));
}

async function testClip(page, clip) {
  await page.loadClips([{ name: clip.name, file: `${DIR}/wav/${kind}/${clip.name}.wav` }]);
  const { heard, log, error } = await page.run(`(async () => {
    audioLog.length = 0;
    const { listen } = await import("/speech.js");
    let error = null;
    const heard = await listen(() => {}).result.catch((e) => { error = e.message; return ""; });
    return { heard, error, log: [...audioLog] };
  })()`);
  return {
    name: clip.name, expected: clip.expected, heard, error,
    wordErrorRate: wordErrorRate(clip.expected, heard),
    termsMissed: (clip.terms || []).filter((term) => !lettersOnly(heard).includes(lettersOnly(term))),
    cutOffEarly: !log.some((entry) => entry.event === "clip ended"),
    chromeRestarts: log.filter((entry) => entry.event === "listening").length - 1,
  };
}

const app = startApp();
await sleep(1000);
// Four Chrome windows share the work to save time.
const groups = [0, 1, 2, 3].map((n) => clips.filter((_, i) => i % 4 === n));
const results = (await Promise.all(groups.map(async (group, n) => {
  const page = await openPage("http://localhost:3000", (kind === "human" ? 9400 : 9410) + n);
  const done = [];
  try {
    for (const clip of group) done.push(await testClip(page, clip));
  } finally { page.close(); }
  return done;
}))).flat();
app.kill();

results.sort((a, b) => a.name.localeCompare(b.name));
await writeFile(`${DIR}/recognition-${kind}-results.json`, JSON.stringify({
  note: `Audio files played into installed Chrome's real speech recognition (en-IN). ${kind === "human" ? "Recorded human speech" : "Synthetic speech"}, not a live microphone.`,
  date: new Date().toISOString(), results,
}, null, 2) + "\n");
for (const r of results) console.log(`${r.name} | WER ${r.wordErrorRate}${r.cutOffEarly ? " | CUT OFF" : ""}${r.error ? ` | ${r.error}` : ""} | restarts ${r.chromeRestarts} | missed ${r.termsMissed.join(", ") || "-"}\n   said:  ${r.expected}\n   heard: ${r.heard}`);
process.exit(0);
