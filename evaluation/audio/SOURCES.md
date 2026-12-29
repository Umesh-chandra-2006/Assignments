# Audio sources

No audio is committed. `.gitignore` excludes the clips and models; the text results are kept.

## Human speech: CMU ARCTIC, speaker "ksp"

- 12 clips of one Indian male speaker reading English sentences from old books.
- Source: http://festvox.org/cmu_arctic/cmu_arctic/cmu_us_ksp_arctic/ (no login needed)
- Licence: "free for use for any purpose (commercial or otherwise)" if the copyright notice is kept,
  changes are marked and authors' names are not removed. Copyright (c) 2005 Carnegie Mellon University.
  See the `COPYING` file at the source.
- Change made: converted with ffmpeg to 48 kHz, 16-bit mono, because Chrome could not decode the originals.
- Not used: speakers `axb` and `slp`, because no licence file came with them.
- Not used: AI4Bharat Svarah, because its Hugging Face page is gated (access must be requested), and Common Voice,
  because I found no direct download without an account.
- Limits: one speaker, a studio recording, and no programming words.

## Synthetic speech: Kokoro

- Made with [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) and the Kokoro-82M model (Apache 2.0).
- Voices: Kokoro's Hindi speakers (`hf_alpha`, `hf_beta`, `hm_omega`, `hm_psi`) reading English.
  This only approximates an Indian accent. It is not a real student.
- The answers in `answers.json` were written by AI.
- `q1-good-pause` has a 3-second gap. `q1-good-noise` has fan-like noise 10 dB below the voice.

## How the audio reaches Chrome

`chrome.js` gives the file to `SpeechRecognition.start(audioTrack)` in the installed Google Chrome (version 159).
The recogniser is Chrome's real one and the microphone is never opened. Proof: a silent track returned
no text, and each file returned its own words.
