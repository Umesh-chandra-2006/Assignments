const $ = (id) => document.getElementById(id);
let session, busy = false, state = "active", offline = false, runLog = false, trainerData = null;
let sentAt = 0, waits = []; // time from sending to hearing her
let stream, recorder, chunks = [], pressedAt = 0, meter, starting = false, cancelStart = false, playToken = 0;
let player, playing = new Set(); // Margaret's voice, played piece by piece as it arrives

for (const slot of document.querySelectorAll(".portrait-slot")) slot.append($("portrait").content.cloneNode(true));
const face = $("scene").querySelector(".portrait");
document.querySelector(".intro .portrait").dataset.mood = "guarded";

async function api(path, options = {}) {
  let r;
  try { r = await fetch(path, options); } catch { throw new Error("I can't reach the server. Check your connection and try again."); }
  if (!r.ok) {
    const detail = await r.json().then((d) => d.detail).catch(() => null);
    throw new Error(typeof detail === "string" ? detail : "Something went wrong. Please try again.");
  }
  return r;
}
const post = (path, body) => api(path, { method: "POST", body });

function el(tag, props = {}, ...children) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
}
function hint(text, isError = false) {
  $("hint").textContent = text;
  $("hint").classList.toggle("error", isError);
}
const IDLE = "Hold the button or the space bar while you speak. You can also tap once to start and again to send.";

// Start
api("/api/status").then((r) => r.json()).then((s) => {
  offline = s.offline;
  runLog = s.run_log;
  if (runLog) $("storage").textContent = "This test copy saves a written record of each session on the computer running it, but no audio.";
  if (s.offline) show("Offline test mode: replies are canned and the voice comes from your browser.");
  else if (s.missing.length) { show(`Setup needed. Add to .env and restart: ${s.missing.join("; ")}`); $("start").disabled = true; }
}).catch(() => {});
function show(text) { $("banner").textContent = text; $("banner").hidden = false; }

$("start").onclick = async () => {
  $("start").disabled = true;
  $("start-error").textContent = "";
  player ||= new AudioContext({ sampleRate: 24000 }); // made on a tap, or browsers keep it silent
  player.resume().catch(() => {});
  try {
    const d = await (await post("/api/sessions")).json();
    session = d.session;
    $("intro").hidden = true;
    $("scene").hidden = false;
    update(d);
    caption(d.line);
    speak(d.line);
  } catch (e) {
    $("start-error").textContent = e.message;
    $("start").disabled = false;
  }
};

// Captions and Margaret's voice
function caption(line) {
  const name = { student: "You", margaret: "Margaret", app: "Practice app, out of character" }[line.who];
  const p = el("p", { className: line.who }, el("b", { textContent: name }), line.text);
  $("captions").append(p);
  $("captions").scrollTop = $("captions").scrollHeight;
  if (line.body) $("body-language").textContent = line.body.replace(/\.?$/, ".");
  if (line.who === "app") $("body-language").textContent = "";
  return p;
}
function hush() {
  playToken++;
  for (const s of playing) { s.onended = null; s.stop(); }
  playing.clear();
  window.speechSynthesis?.cancel();
  face.classList.remove("speaking");
}
// Plays 24 kHz 16-bit sound while it is still arriving. Returns once everything is queued.
async function playArriving(response, isCurrent, onStart, onEnd) {
  const reader = response.body.getReader();
  let held = new Uint8Array(0), at = 0, last = null;
  const queue = (bytes) => {
    const pcm = new DataView(bytes.buffer, bytes.byteOffset), n = bytes.length >> 1;
    const buf = player.createBuffer(1, n, 24000), out = buf.getChannelData(0);
    for (let i = 0; i < n; i++) out[i] = pcm.getInt16(i * 2, true) / 32768;
    const s = player.createBufferSource();
    s.buffer = buf;
    s.connect(player.destination);
    s.onended = () => playing.delete(s);
    playing.add(s);
    at = Math.max(at, player.currentTime + 0.03);
    s.start(at);
    at += buf.duration;
    if (!last) onStart();
    last = s;
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (!isCurrent()) return void reader.cancel().catch(() => {});
      if (value) {
        const joined = new Uint8Array(held.length + value.length);
        joined.set(held); joined.set(value, held.length);
        held = joined;
      }
      // Hold 0.4s before starting, so a slow moment on the network doesn't make her stutter.
      const ready = done ? held.length & ~1 : held.length >= (last ? 4800 : 19200) ? held.length & ~1 : 0;
      if (ready) { queue(held.subarray(0, ready)); held = held.slice(ready); }
      if (done) break;
    }
  } catch (e) {
    if (!last) throw e; // nothing heard yet, so the browser's voice can take over
  }
  if (!last) throw new Error("No sound");
  if (playing.has(last)) { const s = last; s.onended = () => { playing.delete(s); onEnd(); }; } else onEnd();
}
async function speak(line) {
  hush();
  const mine = playToken;
  const from = sentAt;
  sentAt = 0;
  let timed = !from;
  const heard = (voice) => { // counts once per turn, whichever voice is used
    if (timed || mine !== playToken) return;
    timed = true;
    waits.push(performance.now() - from);
    if (runLog) fetch(`/api/sessions/${session}/heard`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ line: line.id, ms: Math.round(waits.at(-1)), voice }) }).catch(() => {});
    trainerData.wait = waits.at(-1);
    drawTrainer();
  };
  const talking = (on, voice) => { if (on) heard(voice); if (mine === playToken) face.classList.toggle("speaking", on && line.who === "margaret"); };
  try {
    if (offline) throw 0;
    const r = await api(`/api/sessions/${session}/speech/${line.id}`);
    await playArriving(r, () => mine === playToken, () => talking(true, "app"), () => talking(false));
  } catch {
    if (mine !== playToken || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(line.text);
    u.lang = "en-GB"; u.rate = 0.9;
    u.onstart = () => talking(true, "browser");
    u.onend = u.onerror = () => talking(false);
    speechSynthesis.speak(u);
  }
}

// One turn
async function send(body) {
  if (busy || state !== "active") return;
  busy = true;
  lock(true);
  hint("Margaret is listening...");
  const wait = el("p", { className: "waiting", textContent: "..." });
  $("captions").append(wait);
  $("captions").scrollTop = $("captions").scrollHeight;
  const t0 = performance.now();
  sentAt = 0;
  try {
    const d = await (await post(`/api/sessions/${session}/turn`, body)).json();
    wait.remove();
    d.total = Math.round(performance.now() - t0);
    caption(d.student);
    caption(d.line);
    d.wait = null;
    update(d);
    sentAt = t0;
    speak(d.line);
    $("notice").textContent = d.notice;
    $("notice").hidden = !d.notice;
    hint(IDLE);
    return true;
  } catch (e) {
    wait.remove();
    hint(e.message, true);
  } finally {
    busy = false;
    lock(false);
  }
}
function lock(on) { $("mic").disabled = on; $("end").disabled = on; $("typed").querySelector("button").disabled = on; }

function update(d) {
  state = d.status;
  face.dataset.mood = d.mood;
  face.classList.toggle("away", state === "paused");
  $("captions").classList.toggle("stopped", state === "paused");
  $("controls").hidden = state !== "active";
  $("paused").hidden = state !== "paused";
  $("end").hidden = state === "paused";
  $("resume").hidden = d.crisis;
  if (state === "paused") $("notice").hidden = true;
  trainerData = { ...trainerData, ...d };
  drawTrainer();
}

// Talking: hold, or tap to start and tap to send
async function startTalking() {
  if (busy || starting || recorder || state !== "active") return;
  starting = true; cancelStart = false;
  pressedAt = Date.now();
  hush();
  try {
    if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error("This browser can't record here. Use Chrome on https or localhost, or type instead.");
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (cancelStart) return stopStream();
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
    recorder = new MediaRecorder(stream, type ? { mimeType: type } : {});
    chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.start();
    $("mic").classList.add("on");
    $("mic-label").textContent = "Listening";
    hint("Let go to send. If you tapped, tap again to send.");
    watchLevel();
    setTimeout((r) => recorder === r && stopTalking(), 60000, recorder);
  } catch (e) {
    stopStream();
    hint(e.name === "NotAllowedError" ? "The microphone is blocked. Allow it in your browser's site settings, or type instead."
      : e.name === "NotFoundError" ? "No microphone found. Plug one in, or type instead." : e.message, true);
  } finally { starting = false; }
}
function stopTalking() {
  if (!recorder) return;
  const r = recorder, short = Date.now() - pressedAt < 400;
  recorder = null;
  r.onstop = () => {
    const blob = new Blob(chunks, { type: r.mimeType });
    stopStream();
    if (short || !blob.size) return hint("That was too short. Hold the button while you speak.", true);
    const f = new FormData();
    f.append("audio", blob, "speech");
    send(f);
  };
  r.stop();
}
function discardTalking() { // turn the microphone off without sending anything
  cancelStart = true;
  if (!recorder) return;
  const r = recorder;
  recorder = null;
  r.onstop = stopStream;
  r.stop();
}
function stopStream() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  clearInterval(meter?.timer);
  meter?.ctx.close();
  meter = null;
  $("mic").classList.remove("on");
  $("mic-label").textContent = "Hold to talk";
}
function watchLevel() {
  const ctx = new AudioContext(), an = ctx.createAnalyser(), data = new Uint8Array(an.fftSize);
  ctx.createMediaStreamSource(stream).connect(an);
  meter = { ctx, timer: setInterval(() => {
    an.getByteTimeDomainData(data);
    $("mic").style.setProperty("--level", Math.min(1, Math.max(...data.map((v) => Math.abs(v - 128))) / 50));
  }, 80) };
}
function press() {
  if (recorder) return stopTalking(); // second tap
  startTalking();
}
function release() {
  if (starting) { if (Date.now() - pressedAt > 350) cancelStart = true; return; } // let go while the permission box was open
  if (recorder && Date.now() - pressedAt > 350) stopTalking();
}
$("mic").addEventListener("pointerdown", (e) => { e.preventDefault(); $("mic").setPointerCapture(e.pointerId); press(); });
$("mic").addEventListener("pointerup", release);
$("mic").addEventListener("pointercancel", release);
$("mic").addEventListener("contextmenu", (e) => e.preventDefault());
$("mic").addEventListener("click", (e) => { if (e.detail === 0 && !e.pointerType) press(); }); // screen readers
const spaceTalks = (e) => e.code === "Space" && !$("scene").hidden && (e.target === document.body || e.target === $("mic"));
addEventListener("keydown", (e) => { if (spaceTalks(e)) { e.preventDefault(); if (!e.repeat) press(); } });
addEventListener("keyup", (e) => { if (spaceTalks(e)) { e.preventDefault(); release(); } });

$("typed").onsubmit = async (e) => {
  e.preventDefault();
  const text = $("typed-text").value.trim();
  if (!text || busy) return;
  hush();
  discardTalking();
  const f = new FormData();
  f.append("text", text);
  if (await send(f)) $("typed-text").value = "";
};

$("resume").onclick = async () => {
  try {
    const d = await (await post(`/api/sessions/${session}/resume`)).json();
    caption(d.line); update(d); speak(d.line);
    $("notice").textContent = d.notice; $("notice").hidden = !d.notice;
  } catch (e) { $("notice").textContent = e.message; $("notice").hidden = false; }
};

// Trainer view
$("trainer-toggle").onclick = () => {
  const open = $("trainer").hidden;
  $("trainer").hidden = !open;
  $("trainer-toggle").setAttribute("aria-expanded", open);
  $("trainer-toggle").textContent = open ? "Hide trainer view" : "Show trainer view";
};
const words = (s) => s.replaceAll("_", " ");
function drawTrainer() {
  const d = trainerData, t = d.trainer, u = t.usage;
  const bar = el("span", { className: "bar" }, el("i"));
  bar.firstChild.style.width = `${t.trust}%`;
  const rows = [
    ["Trust", [`${t.trust} of 100 (${t.mood})${d.change ? `, ${d.change > 0 ? "+" : ""}${d.change} this turn` : ""}`, bar]],
    ["Noticed", [d.student?.signals.map(words).join(", ") || "nothing yet"]],
    ["Remembers", [[t.name, ...t.memory].filter(Boolean).join("; ") || "nothing yet"]],
    ["Shower", [d.outcome]],
  ];
  if (d.student?.wpm) rows.push(["Pace", [`${d.student.wpm} words a minute`]]);
  if (d.ms) rows.push(["Reply time", [`${(d.total / 1000).toFixed(1)}s for the text (speech to text ${d.ms.listen}ms, model ${d.ms.think}ms)`]]);
  if (d.wait) rows.push(["Wait to hear her", [`${(d.wait / 1000).toFixed(1)}s this turn, ${(waits.reduce((a, b) => a + b) / waits.length / 1000).toFixed(1)}s average over ${waits.length}`]]);
  rows.push(["Cost so far", [`$${u.usd.total.toFixed(4)} at paid rates`]]);
  $("trainer").replaceChildren(...rows.flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", {}, ...v)]));
}

// Feedback
async function finish(button) {
  if (busy) return;
  busy = true;
  hush();
  discardTalking();
  lock(true);
  button.disabled = true;
  hint("Writing your feedback...");
  try {
    const f = await (await post(`/api/sessions/${session}/end`)).json();
    drawResult(f);
  } catch (e) {
    busy = false;
    lock(false);
    button.disabled = false;
    hint(e.message, true);
    if (state === "paused") { $("notice").textContent = e.message; $("notice").hidden = false; } // the hint is hidden here
  }
}
$("end").onclick = () => finish($("end"));
$("stop-here").onclick = () => finish($("stop-here"));

function drawResult(f) {
  const title = { full: "Your feedback", support: "This session isn't marked", short: "Not quite enough to go on" }[f.kind];
  const out = [el("h1", { textContent: title, tabIndex: -1 }), el("p", { className: "lead", textContent: f.summary })];
  if (f.next) out.push(el("p", { textContent: f.next }));
  if (f.kind === "full") {
    out.push(el("p", { textContent: {
      agreed: "Margaret agreed to some help.", declined: "Margaret decided against a shower today. That was her choice to make.",
      undecided: "Margaret hadn't made up her mind when you finished." }[f.outcome] }));
    for (const [key, name] of [["communication", "Communication"], ["consent", "Consent"], ["dignity", "Dignity"]]) {
      const a = f[key], rating = el("span", { className: "rating", textContent: a.rating });
      rating.dataset.r = a.rating;
      const card = el("section", { className: "area" }, el("header", {}, el("h2", { textContent: name }), rating), el("p", { textContent: a.strength }));
      if (a.quote) card.append(el("blockquote", { textContent: `You said: "${a.quote}"` }));
      card.append(el("p", {}, el("b", { textContent: "To work on: " }), a.improve), el("p", {}, el("b", { textContent: "You could say: " }), a.try_saying));
      out.push(card);
    }
    const u = f.usage;
    out.push(el("p", { className: "small", textContent: "This feedback is written by AI and can be wrong. Talk it through with your trainer." }));
    out.push(el("p", { className: "small", textContent: `Session cost at paid rates: $${u.usd.total.toFixed(4)} (speech to text $${u.usd.stt.toFixed(4)}, voice $${u.usd.tts.toFixed(4)}, language model $${u.usd.llm.toFixed(4)})` }));
  }
  out.push(el("button", { className: "primary", textContent: "Start again", onclick: () => location.reload() }));
  $("result").replaceChildren(...out);
  $("scene").hidden = true;
  $("result").hidden = false;
  scrollTo(0, 0);
  out[0].focus();
}
