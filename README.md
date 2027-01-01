# Voice input

Dictate into the message box. Tap the microphone beside Send, speak English, Spanish, Italian or Portuguese, and the words appear in the
composer as you talk. Tap again to stop, read it over, and send it yourself with Enter: the plugin never sends.

- **Language**: your settings, Voice input: Automatic (heard in the first two seconds of speech), English, Spanish, Italian
  or Portuguese.
  One language per dictation.
- **Loading**, your settings, per device: load the model at the tap (default), when pointing at the microphone or when
  opening a conversation; keep it unused for 5 minutes (default), 15, 30, 60 or while the page is open.
- **Punctuation, capitals and accents** come from the model; Silero VAD finds the pauses that end a sentence.
- **Your text stays yours**: what was written before is kept, and what you correct while dictating is not overwritten.
- **Private**: speech is recognized in the browser; no audio leaves it. The models (38 MB) are served by your own Pi.

The microphone needs `https://` or `localhost`. Sending, or leaving the conversation, turns it off.

## What is inside

| File in `assets/` | What |
| --- | --- |
| `en-es-it-pt.tzf.gz` | TinyASR's English, Spanish, Italian and Portuguese model |
| `silero_vad.onnx.gz` | Silero VAD: speech and pauses |
| `tinylid.bin.gz` | tinylid: which language is spoken |
| `tinyasr.wasm`, `tinyasr-relaxed.wasm` | the recognizer, for browsers without and with relaxed SIMD |
| `worker.js` | runs it, off the page's thread |

All but `worker.js` are unchanged from [dkaraush/tinyasr](https://github.com/dkaraush/tinyasr) at commit `388ffb2`
(Apache 2.0); Silero VAD is MIT. Their licences are in `licenses/`. After replacing a file, change `FILES_VERSION` in
`worker.js`: browsers keep the files by it.

`test/audio/es.wav` is a recording of [FLEURS](https://huggingface.co/datasets/google/fleurs) (CC BY 4.0), converted to
16 bits with silence around it.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:browser   # dictations in a real page, a recording as the microphone; needs Chromium
```
