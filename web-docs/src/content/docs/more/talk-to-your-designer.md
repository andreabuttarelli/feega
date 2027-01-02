---
title: Talk to your Designer
description: Press Talk, speak while you work, and the Designer gets what you said with what you selected, panned and clicked at that moment.
sidebar:
  order: 8
---

**Talk** is the first button of the floating bar at the bottom of the canvas. On Apple Silicon Macs (macOS 15 or newer), Linux x64 and Windows x64, the first click offers a one-time download of [blood-stt](https://github.com/forktheseguys/blood-stt) and the TinyASR pack for your system language (about 39 MB), as described in [Dictation](/more/chat-with-your-agent/#dictation). On a Mac where Apple speech works, Cancel skips the download and uses Apple speech for the rest of the session. On Intel Macs and macOS 14 or older, Talk uses Apple speech with no download, or sets up Whisper when needed. While you talk, a live bubble shows the words as Feega recognizes them.

Click **Talk** and work as you normally do, saying what you want: "make this one bigger, then move that one up". A red dot and a timer show it is recording. Click again to send. Press Esc to throw the recording away.

What you say appears above the button as you speak, grey while Feega is still listening and solid once it is sure. A final pass over the whole recording corrects it when you stop.

While you talk, Feega notes with timestamps from the start of the audio:

- the elements you select (file, line and label)
- camera pans and zoom
- page changes and the device frame in focus
- clicks on the canvas
- text edits

When you stop, the audio is transcribed. On supported systems Feega tries blood-stt first (detecting and switching across 75 languages, and offering any missing language pack), then Apple speech in the detected language on a Mac, then your cloud provider if you set one, then local Whisper. The Designer receives one message: the transcript, each sentence followed by the element that was selected when you said it, and the other things you did in that window. "This one" therefore maps to the element you had just clicked. The Designer decides whether to do the work or hand part of it to a teammate, with the same agent-to-agent messaging used everywhere else.

Each talk is kept in `.feega/talks/<date-time>/`: `audio.caf` and `timeline.json`. The folder ignores itself in git.

## Permissions

The first talk asks macOS for two permissions for "Feega Dictation": Microphone and Speech Recognition. If you refuse, Talk says the microphone is blocked. Allow both in System Settings > Privacy & Security, then talk again. A permission problem never sends your audio to another engine.

## Cloud transcription

Audio leaves your computer only when you configure a provider. Set these in the environment that starts your editor:

| Variable | Meaning |
|---|---|
| `FEEGA_STT_PROVIDER` | `openai` (default, any OpenAI-compatible or self-hosted Whisper endpoint) or `elevenlabs` |
| `FEEGA_STT_KEY` | the provider key |
| `FEEGA_STT_URL` | base URL of a self-hosted endpoint, for example `http://localhost:9000/v1` |
| `FEEGA_STT_MODEL` | model name, `whisper-1` or `scribe_v1` by default |

The provider is used when blood-stt and Apple speech do not handle the audio (for example, a language without an installed pack) or fail for a reason other than permissions. Local Whisper stays the last fallback.

## When it cannot read your words

The notice under the button says why, and goes away after a few seconds, when you click it or when you start a new talk. The recording stays in `.feega/talks`.
