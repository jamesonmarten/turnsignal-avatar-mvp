# Turnsignal

Turnsignal is an independent browser prototype for practicing difficult conversations. Mira is an original illustrated AI practice partner, not a reconstruction of Emma or Nora. The demo has no app backend, accounts, camera access, or stored transcripts.

## Try it

1. Leave **Scripted practice** selected and send “My manager wants the report by Friday, but I need more time.” Follow with “Make it shorter.”
2. With voice enabled and a local English voice installed, press **Interrupt** or Escape while Mira speaks, then send a correction. Starting the microphone also interrupts playback. Click **Finish and send** after speaking. Recognition may end automatically; only final results become turns.
3. Try **On-device AI (Chrome)** for open-ended replies on eligible desktop Chrome installations. This is opt-in and may trigger a model download. If unavailable, the UI explains why and switches back to Scripted practice. These generated replies can be inaccurate; don't use the demo for sensitive conversations.
4. Run both silent replays under **Turn-taking lab**; neither needs a microphone or a voice. A pause replay nods on partial input and waits for final commit before replying. An interruption replay marks the first reply interrupted and displays a revised, customer-facing response. Replays use a separate history and don't populate live metrics.

Voice playback uses a local English system voice. The browser's microphone recognition service may process audio remotely; Turnsignal does not upload microphone recordings itself. Chat and timing samples are kept in page memory; **Clear** resets them. Timing uses the median of up to 50 samples: input commit to rendered reply, input commit to the speech engine's start event, and interrupt to synchronous cancellation dispatch. The first two do not include upstream speech recognition; the last is not measured speaker silence.

## What the public evidence shows

| Evidence | What it establishes | MVP decision |
|---|---|---|
| [Public demo](https://emma.nuancelabs.ai/) | Browser conversation preview with Emma and Nora persona choices. Its lobby presents terms, age, and recording consent before connection. | Independent avatar, explicit microphone action, no camera or recording by the app. |
| [Nuance Labs' research write-up](https://www.nuancelabs.ai/research/meet-emma-the-first-nuplex-persona) | The company attributes Emma's behavior to Nuplex 1.0, reports measures of turn timing, and describes gaze, performative character design, licensed likeness and voice, and limits around pauses and noise. The reported timing overlap is their metric, not independently replicated here. | Time resting, listening and speaking behaviors separately; exercise pauses and interruptions without copying the character or computing a false parity score. |
| [Architecture overview](https://www.nuancelabs.ai/) and [press release](https://www.nuancelabs.ai/press/nuance-labs-series-a-release) | The vendor describes simultaneous audiovisual input and output and an autoregressive audio/visual token approach. That does not disclose tokenizers, model sizes, training data, serving architecture, or weights. The [API dashboard](https://platform.nuancelabs.ai/) requires sign-in. | Implement a testable, modular browser pipeline; do not infer private internals or use a vendor account. |
| [Moshi paper](https://arxiv.org/abs/2410.00037) | An independently documented approach to genuine full-duplex speech models two concurrent speech streams. It does not identify Nuplex's implementation. | A possible future audio baseline, not a dependency or feature in this release. |
| [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) | A capability-gated local text generation API on supported desktop installations. | Add optional open-ended text generation without a public inference endpoint or exposed key. |

This MVP is **turn-based with explicit barge-in**, not a full-duplex multimodal foundation model. It doesn't track gaze, read the user's expression, infer emotion, or lip-sync at phoneme level. The illustrated face uses CSS states for gaze, blink, nod, and mouth movement. A real parity study would need participant consent, acoustic onset measurement, false-interruption and overlap testing under noise, and a continuous audio/video baseline.

## Run and validate

Serve `public/` over localhost; no install or build step is required:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory public
node --test test/*.test.mjs
```

Open `http://127.0.0.1:4173`. Validate both replay completions, a typed correction, Escape during voice playback, the microphone permission-denied path, and the optional model unavailable path. Check reduced motion and a narrow viewport. `vercel.json` configures static hosting with `public/` as the output directory.
