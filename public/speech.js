// Wraps the browser's Web Speech API: speak() talks, listen() hears.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const LANGUAGE = "en-IN";
export const SILENCE_MS = 4000; // silence after speech that ends the answer (Warm-up allows more)
const NO_SPEECH_MS = 30000; // how long to wait for the first word
const MAX_ANSWER_CHARS = 4500; // the server accepts up to 5000

export const canSpeak = "speechSynthesis" in window;
export const canListen = Boolean(Recognition);

// Ask for the microphone up front, so a refusal shows before the first question.
export async function microphoneAllowed() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking() {
  if (canSpeak) speechSynthesis.cancel();
}

// Resolves when speech has ended, so the caller can safely start listening.
export function speak(text) {
  if (!canSpeak) return Promise.resolve();
  stopSpeaking();

  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = LANGUAGE;
    utterance.voice = speechSynthesis.getVoices().find((v) => v.lang === LANGUAGE) || null;

    const finish = () => {
      clearTimeout(backup);
      setTimeout(resolve, 300); // let the last sound fade before listening
    };
    // Chrome sometimes never reports the end of speech, so stop it ourselves.
    const backup = setTimeout(() => {
      stopSpeaking();
      finish();
    }, 5000 + text.split(" ").length * 700);

    utterance.onend = finish;
    utterance.onerror = finish; // the question is also on screen, so carry on
    speechSynthesis.speak(utterance);
  });
}

const ERROR_MESSAGES = {
  "not-allowed": "Microphone access is blocked.",
  "service-not-allowed": "Speech recognition is blocked in this browser.",
  "audio-capture": "No microphone was found.",
  network: "Speech recognition lost its connection.",
};

// Starts listening. Returns:
//   result   - promise of the full transcript ("" if nothing was heard)
//   finish() - end the answer now
//   cancel() - stop and throw the answer away
export function listen(onTranscript, silenceMs = SILENCE_MS) {
  const recognition = new Recognition();
  recognition.lang = LANGUAGE;
  recognition.continuous = true;
  recognition.interimResults = true;

  let earlierText = ""; // from before Chrome last restarted recognition
  let currentText = "";
  let silenceTimer;
  let noSpeechTimer;
  let restartTimer;
  let ending = false;
  let settle;
  let fail;
  const result = new Promise((resolve, reject) => { settle = resolve; fail = reject; });

  const fullText = () => `${earlierText} ${currentText}`.trim();

  function clearTimers() {
    clearTimeout(silenceTimer);
    clearTimeout(noSpeechTimer);
    clearTimeout(restartTimer);
  }

  function finish() {
    if (ending) return;
    ending = true;
    clearTimers();
    recognition.stop(); // Chrome may still send its last words, then fires onend
    setTimeout(() => settle(fullText()), 1000); // in case onend never comes
  }

  function cancel() {
    ending = true;
    clearTimers();
    recognition.abort();
    settle("");
  }

  recognition.onstart = () => {
    if (!noSpeechTimer) noSpeechTimer = setTimeout(finish, NO_SPEECH_MS);
  };

  recognition.onresult = (event) => {
    currentText = Array.from(event.results, (item) => item[0].transcript.trim()).join(" ");
    if (!fullText()) return;
    onTranscript(fullText());
    if (ending) return;

    clearTimeout(noSpeechTimer);
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(finish, silenceMs);
    if (fullText().length > MAX_ANSWER_CHARS) finish();
  };

  recognition.onerror = (event) => {
    // "no-speech" and "aborted" are followed by onend, which restarts listening.
    if (ending || event.error === "no-speech" || event.error === "aborted") return;
    ending = true;
    clearTimers();
    fail(new Error(ERROR_MESSAGES[event.error] || `Speech recognition failed (${event.error}).`));
  };

  recognition.onend = () => {
    if (ending) return settle(fullText());
    // Chrome stops by itself after a quiet spell. Keep the text and start again.
    earlierText = fullText();
    currentText = "";
    restartTimer = setTimeout(() => recognition.start(), 250);
  };

  recognition.start();
  return { result, finish, cancel };
}
