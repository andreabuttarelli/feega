---
title: Talk to your Designer
description: Press Talk, speak while you work, and the Designer gets what you said with what you selected, panned and clicked at that moment.
sidebar:
  order: 8
---

**Talk** is the first button of the floating bar at the bottom of the canvas. On a Mac it is always there. The first click sets voice up once (Whisper and a speech model, with progress on the button), as described in [Dictation](/more/chat-with-your-agent/#dictation), then you click again to talk.

Click **Talk** and work as you normally do, saying what you want: "make this one bigger, then move that one up". A red dot and a timer show it is recording. Click again to send. Press Esc to throw the recording away.

What you say appears above the button as you speak, grey while Feega is still listening and solid once it is sure. A final pass over the whole recording corrects it when you stop.

While you talk, Feega notes with timestamps from the start of the audio:

- the elements you select (file, line and label)
- camera pans and zoom
- page changes and the device frame in focus
- clicks on the canvas
- text edits

When you stop, the audio is transcribed locally, in the language you spoke. The Designer receives one message: the transcript, each sentence followed by the element that was selected when you said it, and the other things you did in that window. "This one" therefore maps to the element you had just clicked. The Designer decides whether to do the work or hand part of it to a teammate, with the same agent-to-agent messaging used everywhere else.

Each talk is kept in `.feega/talks/<date-time>/`: `audio.caf` and `timeline.json`. The folder ignores itself in git.
