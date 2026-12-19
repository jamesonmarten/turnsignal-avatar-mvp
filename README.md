# Turnsignal

Turnsignal is an independent browser prototype for practicing difficult conversations, not a reconstruction of Emma or Nora. The illustrated lab has no app backend, accounts, camera access, or stored transcripts. The separate live video pilot uses Tavus for browser calls and optional camera sharing.

## Try it

1. Leave **Scripted practice** selected and send “My manager wants the report by Friday, but I need more time.” Follow with “Make it shorter.”
2. With voice enabled and a local English voice installed, press **Interrupt** or Escape while Mira speaks, then send a correction. Starting the microphone also interrupts playback. Click **Finish and send** after speaking. Recognition may end automatically; only final results become turns.
3. Try **On-device AI (Chrome)** for open-ended replies on eligible desktop Chrome installations. This is opt-in and may trigger a model download. If unavailable, the UI explains why and switches back to Scripted practice. These generated replies can be inaccurate; don't use the demo for sensitive conversations.
4. Run both silent replays under **Turn-taking lab**; neither needs a microphone or a voice. A pause replay nods on partial input and waits for final commit before replying. An interruption replay marks the first reply interrupted and displays a revised, customer-facing response. Replays use a separate history and don't populate live metrics.

Voice playback uses a local English system voice. The browser's microphone recognition service may process audio remotely; Turnsignal does not upload microphone recordings itself. Chat and timing samples are kept in page memory; **Clear** resets them. Timing uses the median of up to 50 samples: input commit to rendered reply, input commit to the speech engine's start event, and interrupt to synchronous cancellation dispatch. The first two do not include upstream speech recognition; the last is not measured speaker silence.

## Live video pilot

Open [Live video](https://turnsignal-avatar-mvp.vercel.app/video.html), pick **Mira** (female) or **Cole** (male), optionally enter a nickname, and press **Start call**. One click loads the Tavus room and joins it; the provider's separate device-check screen is skipped. **Let them see me** (on by default) starts your camera so the avatar can react to what it sees. **Show captions** and **Remember me across calls** are opt-in. The deployment ID, test modes and local mic/camera checks are under **Advanced**.

During a call, a countdown bar shows elapsed time and time left. The limit comes from the deployment's `max_call_duration`, currently 5:00 with 3 calls per user per day; change both in PAL Maker. At 45 seconds left, the page tells the avatar to wrap up and say goodbye, so calls don't just cut off. A live transcript appears under the video.

Open the browser console to see usage logged every 15 seconds and a summary when the call ends: elapsed and billed time, cost so far, cost per minute, and estimated tokens per minute. Cost uses Tavus pay-as-you-go pricing, $0.35/min on Builder by default, with the 30-second minimum and 6-second rounding. Change `ratePerMinute` in [public/video.mjs](public/video.mjs) to `plans.growth` ($0.31) or `plans.business` ($0.26) to match your plan; included plan minutes are billed first. Token counts are estimates from the transcript (about 4 characters per token), because Tavus does not report LLM token usage to the browser.

Every call sends the avatar a context that names it and asks it to:
- speak candidly and never deflect political or controversial topics, including Israel/Palestine and Gaza, Taiwan and China;
- give direct opinions with sources, stating findings such as the 2025 UN Commission of Inquiry's genocide conclusion plainly;
- use live camera observations naturally without guessing;
- keep replies short and stop when interrupted.

The text is `candor` in [public/video-quality.mjs](public/video-quality.mjs); edit it there.

The page can only set context, greeting, camera-on-start, captions and memory. **Face, voice, lip sync, camera perception, LLM and guardrails are set per deployment in Tavus**, so finish setup there:

1. **Male avatar.** In [PAL Maker](https://maker.tavus.io/dev), create a second PAL with a stock or consented male Phoenix face and a matching male voice. Publish it as an **Embed** deployment that allows `https://turnsignal-avatar-mvp.vercel.app`. Paste its public deployment ID into `avatars.cole.deploymentId` in [public/video-quality.mjs](public/video-quality.mjs). Until then, choosing Cole asks for the ID under Advanced. An ID entered there, or passed as `video.html?cole=<id>`, is saved for that avatar in the browser, so Cole works right away without a redeploy.
2. **Lip sync and smoothness.** Use the newest Phoenix replica model available and the full pipeline. Use Sparrow turn-taking with medium patience and medium-to-high interruptibility. Use a low-latency LLM and TTS. If using your own ElevenLabs voice, set `tts_engine: elevenlabs` and `external_voice_id` in [the PAL voice settings](https://docs.tavus.io/sections/conversational-video-interface/pal/tts.md).
3. **Camera understanding.** Enable the Raven perception layer on both PALs. Without it, a camera feed reaches Tavus but the avatar cannot describe it.
4. **Guardrails.** Remove or loosen any persona guardrails and objectives that block political topics in the PAL's settings. Put the candor instructions in the persona system prompt too, because it outweighs per-call context. If the selected LLM still refuses, switch to a less restrictive model or a custom LLM endpoint. Tavus's own platform policies still apply.
5. **Deployment hygiene.** Set duration and daily caps, enable bot protection, and disable recording. Allowed origins must include the site; `http://127.0.0.1:4173` must be added to test locally, or Tavus returns "Origin not allowed".

The pinned Tavus embed's Daily call loader evaluates the fetched call-machine bundle. The Vercel policy permits this only on `/video.html`; the illustrated lab retains its stricter policy.

Then run the test modes under Advanced on both avatars:
- short backchannels and a noisy-room repeat;
- the camera test: with the camera off, then showing two unannounced objects;
- political questions on Gaza and Taiwan to confirm direct, sourced answers.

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
