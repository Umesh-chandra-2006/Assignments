// Starts the installed Google Chrome with a separate profile and controls it.
// Speech recognition is Chrome's real one. It is given an audio track made from
// a WAV file, so the computer's microphone is never opened.
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Runs in the page before the app loads. Each new recognition object hears the
// next clip in window.clips (or the one window.pickClip chooses), then silence.
function installAudio() {
  window.clips = [];
  window.audioLog = [];
  const log = (event, detail = "") => audioLog.push({ ms: Math.round(performance.now()), event, detail });
  let context, output;

  async function play(clip) {
    const bytes = Uint8Array.from(atob(clip.base64), (c) => c.charCodeAt(0));
    const source = context.createBufferSource();
    source.buffer = await context.decodeAudioData(bytes.buffer);
    source.connect(output);
    source.onended = () => log("clip ended", clip.name);
    log("clip started", clip.name);
    source.start();
  }

  navigator.mediaDevices.getUserMedia = async () => new MediaStream();
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const realStart = Recognition.prototype.start;
  Recognition.prototype.start = function () {
    if (!context) {
      context = new AudioContext();
      output = context.createMediaStreamDestination();
    }
    log("listening", window.speechSynthesis.speaking ? "WHILE SPEAKING" : "");
    realStart.call(this, output.stream.getAudioTracks()[0]);
    if (this.hasClip) return; // Chrome stopped and the app started it again
    this.hasClip = true;
    this.addEventListener("error", (event) => log("error", event.error));
    this.addEventListener("end", () => log("recognition ended"));
    const clip = window.pickClip ? window.pickClip() : window.clips.shift();
    if (clip) setTimeout(() => play(clip), 800);
  };
}

export async function openPage(url, port) {
  const chrome = spawn(CHROME, [
    "--headless=new", "--no-first-run", "--mute-audio", "--window-size=1280,900",
    "--autoplay-policy=no-user-gesture-required", `--remote-debugging-port=${port}`,
    `--user-data-dir=${path.join(tmpdir(), `dyc-chrome-${port}`)}`, "about:blank",
  ], { stdio: "ignore" });

  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => []);
    target = list.find((item) => item.type === "page");
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });

  let nextId = 1;
  const waiting = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    waiting.get(message.id)?.(message.result);
    if (message.method === "Runtime.exceptionThrown") console.log("PAGE ERROR", JSON.stringify(message.params).slice(0, 400));
  };
  const send = (method, params = {}) => new Promise((done) => {
    waiting.set(nextId, done);
    socket.send(JSON.stringify({ id: nextId++, method, params }));
  });
  // Run code in the page and return its value.
  const run = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression, awaitPromise: true, returnByValue: true, userGesture: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${installAudio})()` });
  await send("Page.navigate", { url });
  await sleep(1500);

  return {
    run,
    async loadClips(files) {
      for (const { name, file } of files) {
        const base64 = (await readFile(file)).toString("base64");
        await run(`clips.push(${JSON.stringify({ name, base64 })}), 0`);
      }
    },
    async screenshot() {
      return Buffer.from((await send("Page.captureScreenshot")).data, "base64");
    },
    close() { socket.close(); chrome.kill(); },
  };
}

export function startApp(env = {}) {
  return spawn(process.execPath, ["--env-file=.env", "dev-server.js"], {
    env: { ...process.env, ...env }, stdio: ["ignore", "ignore", "inherit"],
  });
}
