# Turnsignal

Turnsignal is an independent browser prototype for practicing difficult conversations, not a reconstruction of Emma or Nora. The illustrated lab has no app backend, accounts, camera access, or stored transcripts. The separate live video pilot uses Tavus for browser calls and optional camera sharing.

## Try it

1. Leave **Scripted practice** selected and send “My manager wants the report by Friday, but I need more time.” Follow with “Make it shorter.”
2. With voice enabled and a local English voice installed, press **Interrupt** or Escape while Mira speaks, then send a correction. Starting the microphone also interrupts playback. Click **Finish and send** after speaking. Recognition may end automatically; only final results become turns.
3. Try **On-device AI (Chrome)** for open-ended replies on eligible desktop Chrome installations. This is opt-in and may trigger a model download. If unavailable, the UI explains why and switches back to Scripted practice. These generated replies can be inaccurate; don't use the demo for sensitive conversations.
4. Run both silent replays under **Turn-taking lab**; neither needs a microphone or a voice. A pause replay nods on partial input and waits for final commit before replying. An interruption replay marks the first reply interrupted and displays a revised, customer-facing response. Replays use a separate history and don't populate live metrics.

Voice playback uses a local English system voice. The browser's microphone recognition service may process audio remotely; Turnsignal does not upload microphone recordings itself. Chat and timing samples are kept in page memory; **Clear** resets them. Timing uses the median of up to 50 samples: input commit to rendered reply, input commit to the speech engine's start event, and interrupt to synchronous cancellation dispatch. The first two do not include upstream speech recognition; the last is not measured speaker silence.

## Live video pilot

Casual conversation is the default. Enter an optional nickname (for example, `Big Daddy`) before loading the room to use it in Mira’s greeting and conversation. The nickname is sent to Tavus for the call, not saved by Turnsignal. Workplace practice remains available as a separate mode.

**Let Mira remember me** is off by default. When checked before loading the room, the player uses Tavus's anonymous browser-specific memory for that deployment. Check it on a later visit to reuse that memory in the same browser. Leaving it unchecked does not attach a memory store and does not erase any existing Tavus memories.

Open [Live video](https://turnsignal-avatar-mvp.vercel.app/video.html), choose a scenario, and select **Load video room**. Mira’s public Embed ID is prefilled. This is separate from the illustrated lab: video, voice, device checks, and turn-taking come from a Tavus real-time WebRTC call. The launcher does not accept a vendor key, does not create a call until the user presses the provider's Start button, and does not record media or transcripts. The visitor's camera starts off; it can be enabled in the player with browser permission.

The pinned Tavus embed's Daily call loader evaluates the fetched call-machine bundle. The Vercel policy permits this only on `/video.html`; the illustrated lab retains its stricter policy.

Use the local microphone and camera checks before loading the room to distinguish browser or device problems from issues inside the call. They require a click, stop all tracks afterward, and do not send captured media to Tavus. The microphone check detects a signal, not speech recognition; the camera check confirms capture, not visual understanding.

1. In [Tavus PAL Maker](https://maker.tavus.io/dev), select a stock or consented, fully tuned Phoenix face. For speech start with a Tavus-managed voice; if using your own ElevenLabs voice, configure `external_voice_id`, `tts_engine: elevenlabs`, and an ElevenLabs model in [the PAL voice settings](https://docs.tavus.io/sections/conversational-video-interface/pal/tts.md). Keep private-voice credentials in the provider's own settings. Compare the managed voice and ElevenLabs on identical prompts rather than assuming either sounds better.
2. Use the full pipeline, Sparrow-2, medium turn-taking patience, and medium interruptibility as a baseline. Raise interruptibility only if deliberate corrections fail; retest “mm-hmm” and room noise before keeping the change. Camera-based voice isolation is not used when the visitor's camera is off.
3. Publish an **Embed** deployment, allow `https://turnsignal-avatar-mvp.vercel.app`, set duration and daily caps, and enable bot protection on public deployments. Disable recording and keep per-visitor memory off by default in the provider settings; the video page enables it only on opt-in. Paste only the public `deployment_id` on the video page. The ID is not saved by Turnsignal.
4. Run the in-app scenarios plus short backchannels and a noisy-room repeat. Use headphones and a normal network, then repeat on a degraded network. Compare against a human call with the same prompts, devices, and connection. For camera understanding, test with the camera off first, then enable it and show two unannounced objects in sequence. Check that the PAL accurately describes the current object and color without using details from the previous turn. An enabled camera or local preview alone does not demonstrate that the PAL understood the video.

For a no-account reference, the video page links to the [public call demo from the LiveAvatar documentation](https://docs.liveavatar.com/). It runs separately and does not use Turnsignal's scenario configuration, voice, or timing instrumentation.

### Realism release gate

Use at least 20 clean reply transitions and 20 deliberate interruptions per candidate configuration. Time decoded or recorded audio, not the browser speaking events shown by the app. If recording is used for testing, obtain explicit consent. As starting engineering targets, require clean reply-gap p95 at or below 900 ms, intentional barge-in stop p95 at or below 400 ms, no premature answers in the tested one-second unfinished-thought pauses, and no clipped speech or visible persistent lip-sync drift. Have multiple reviewers compare randomized human and AI clips for visual artifacts, audio defects, and cadence. Disclose that the product is AI; do not claim indistinguishability from a small sample or a pass on the latency targets. These are proposed gates, **not measured results**. A real provisioned room and live participants are required to evaluate them.

For lip sync, use the audio and video from the same playback recording. Step through repeated P and B releases and compare the first frame where the lips open with the audible burst on the waveform. Log the signed offset (audio minus video) for each usable token, including early and late in the call and after an interruption. Target a mismatch of no more than one captured video frame per token and no visible drift. WebRTC connection, decoded media tracks, and speaking-event timestamps do not establish lip sync.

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

Open `http://127.0.0.1:4173`. Validate both replay completions, a typed correction, Escape during voice playback, the microphone permission-denied path, and the optional model unavailable path. Check reduced motion and a narrow viewport. `vercel.json` configures static hosting with `public/` as the output directory and gives only the live video page access to the provider SDK.
