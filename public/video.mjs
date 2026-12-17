import { avatars, conversationOptions, deploymentId, scenarios, speakingMetrics } from './video-quality.mjs';

const $ = id => document.getElementById(id);
const form = $('video-form');
const input = $('deployment');
const scenario = $('scenario');
const nickname = $('nickname');
const remember = $('remember');
const cameraOn = $('camera-on');
const captions = $('captions');
const avatarInputs = [...document.querySelectorAll('input[name="avatar"]')];
const advanced = form.querySelector('details');
const selectedAvatar = () => avatarInputs.find(radio => radio.checked)?.value ?? 'mira';
const container = $('video-call');
const status = $('video-status');
const deviceStatus = $('device-status');
const deviceButtons = [$('check-mic'), $('check-camera')];
let session;
let sdk;

async function checkDevice(kind) {
  const microphone = kind === 'microphone';
  deviceButtons.forEach(button => { button.disabled = true; });
  $('connect').disabled = true;
  deviceStatus.textContent = `Requesting ${kind} access for a local check…`;
  let stream;
  let audio;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('Media capture unavailable', 'NotSupportedError');
    if (microphone) audio = new AudioContext();
    stream = await navigator.mediaDevices.getUserMedia(microphone ? { audio: true } : { video: true });
    if (!microphone) {
      deviceStatus.textContent = 'Camera capture works locally. In the call, select Enable camera. This check does not verify that Mira can interpret the video.';
      return;
    }
    await audio.resume();
    const analyser = audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    deviceStatus.textContent = 'Speak normally now. Checking for a microphone signal…';
    const deadline = performance.now() + 3500;
    while (performance.now() < deadline) {
      analyser.getFloatTimeDomainData(samples);
      if (samples.some(sample => Math.abs(sample) >= 0.02)) {
        deviceStatus.textContent = 'Microphone signal detected locally. In the call, check that the mic is unmuted. This does not verify that Mira heard you.';
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    deviceStatus.textContent = 'No microphone signal detected. Check the selected input and physical mute in your system sound settings, then try again.';
  } catch (error) {
    if (error.name === 'NotAllowedError') {
      deviceStatus.textContent = `${kind === 'camera' ? 'Camera' : 'Microphone'} access was denied. Allow it in this site’s browser permissions and your system privacy settings, then retry.`;
    } else if (error.name === 'NotFoundError') {
      deviceStatus.textContent = `No ${kind} was found. Connect or enable one in your system settings, then retry.`;
    } else {
      deviceStatus.textContent = `Could not check the ${kind}: ${error.message}`;
    }
  } finally {
    stream?.getTracks().forEach(track => track.stop());
    deviceButtons.forEach(button => { button.disabled = false; });
    $('connect').disabled = false;
    if (audio) await audio.close();
  }
}

function loadEmbed() {
  if (customElements.get('tavus-embed')) return Promise.resolve();
  if (sdk) return sdk;
  sdk = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/@tavus/embed@0.27.0/dist/index.iife.js';
    script.integrity = 'sha384-/koXsWpa6h059qJ//lpSBYCJrMZPgV6DgJrVh/FwvtVtPpzcECQMsGQPDMEsiN0w';
    script.crossOrigin = 'anonymous';
    const timer = setTimeout(failed, 12000);
    function failed() {
      clearTimeout(timer);
      script.remove();
      reject(new Error('The Tavus player did not load. Check your connection and try again.'));
    }
    script.onerror = failed;
    script.onload = () => {
      if (!customElements.get('tavus-embed')) return failed();
      clearTimeout(timer);
      resolve();
    };
    document.head.append(script);
  }).catch(error => {
    sdk = undefined;
    throw error;
  });
  return sdk;
}

function busy(value) {
  input.disabled = scenario.disabled = nickname.disabled = remember.disabled = cameraOn.disabled = captions.disabled = $('connect').disabled = value;
  avatarInputs.forEach(radio => { radio.disabled = value; });
  deviceButtons.forEach(button => { button.disabled = value; });
  $('disconnect').disabled = !value;
}

function renderMetrics(metrics) {
  for (const [key, values] of Object.entries(metrics.results())) {
    $(`${key}-gap`).textContent = values ? `${values.p50} / ${values.p95} ms · n=${values.count}` : '—';
  }
}

async function disconnect(message = 'Video room disconnected.') {
  if (!session) return;
  const current = session;
  session = undefined;
  clearTimeout(current.timer);
  $('disconnect').disabled = true;
  status.textContent = 'Closing video room…';
  try {
    if (typeof current.embed?.destroy === 'function') await current.embed.destroy();
    status.textContent = message;
  } catch {
    status.textContent = 'The player reported an error while closing. The video room was removed from this page.';
  } finally {
    container.replaceChildren();
    container.hidden = true;
    busy(false);
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (session) return;
  const avatarKey = selectedAvatar();
  const avatar = avatars[avatarKey];
  const id = deploymentId(input.value);
  if (!id) {
    advanced.open = true;
    status.textContent = input.value.trim()
      ? 'Enter a public Tavus Embed deployment ID (not a URL, PAL ID, or API key).'
      : `${avatar.name} needs a Tavus deployment. Publish an Embed with a ${avatarKey === 'cole' ? 'male' : 'female'} face in PAL Maker, then paste its deployment ID here.`;
    input.focus();
    return;
  }
  const current = { metrics: speakingMetrics(), connected: false };
  const { context, greeting } = conversationOptions(scenario.value, nickname.value, avatarKey);
  const memoryEnabled = remember.checked;
  const camera = cameraOn.checked && scenario.value !== 'camera';
  const showCaptions = captions.checked;
  session = current;
  busy(true);
  renderMetrics(current.metrics);
  status.textContent = `Connecting to ${avatar.name}…`;
  try {
    await loadEmbed();
    if (session !== current) return;
    const embed = document.createElement('tavus-embed');
    current.embed = embed;
    embed.setAttribute('deployment-id', id);
    embed.setAttribute('conversational-context', context);
    embed.setAttribute('custom-greeting', greeting);
    embed.setAttribute('camera-on-start', camera ? 'on' : 'off');
    embed.setAttribute('override-config', JSON.stringify({
      customization: {
        show_haircheck: false,
        conversation: {
          unique_memory_tag: memoryEnabled,
          enable_closed_captions: showCaptions,
          closed_captions_on_by_default: showCaptions,
        },
      },
    }));

    function on(event, handler) {
      embed.addEventListener(`tavus:${event}`, ({ detail }) => {
        if (session === current) handler(detail);
      });
    }
    on('ready', () => {
      clearTimeout(current.timer);
      status.textContent = `Joining ${avatar.name}… allow microphone${camera ? ' and camera' : ''} access if asked, or press Start in the player.`;
      if (typeof embed.startConversation === 'function') embed.startConversation();
    });
    on('conversation-started', () => {
      current.connected = true;
      current.metrics = speakingMetrics();
      renderMetrics(current.metrics);
      status.textContent = `Live with ${avatar.name}. Just talk; interrupt anytime.`;
    });
    on('conversation-ended', () => {
      current.connected = false;
      status.textContent = 'Call ended. Review the quality check and timing samples below.';
    });
    on('mode-change', detail => {
      if (detail?.mode === 'unavailable') {
        status.textContent = 'This call could not start. Check the message in the player for details.';
      }
    });
    on('error', detail => {
      clearTimeout(current.timer);
      status.textContent = detail?.code === 'MICROPHONE_BLOCKED_BY_PAGE'
        ? 'The browser blocked the microphone. Check site permissions before joining.'
        : detail?.message
          ? `Tavus could not start the call: ${detail.message}`
          : 'Tavus could not load or start this room. Check the ID, allowed origin, call limits, and any message in the player.';
    });
    on('protocol-message', detail => {
      if (!current.connected) return;
      current.metrics.observe(detail, performance.now());
      renderMetrics(current.metrics);
    });
    current.timer = setTimeout(() => {
      if (session === current) void disconnect('The deployment did not become ready. Check the ID and allowed origin, then try again.');
    }, 14000);
    container.hidden = false;
    container.append(embed);
  } catch (error) {
    if (session === current) void disconnect(error.message);
  }
});

function showAvatar() {
  input.value = avatars[selectedAvatar()].deploymentId;
}

function showScenario() {
  $('scenario-instructions').textContent = scenarios[scenario.value].instructions;
}

scenario.addEventListener('change', showScenario);
avatarInputs.forEach(radio => radio.addEventListener('change', showAvatar));
showAvatar();
deviceButtons[0].addEventListener('click', () => void checkDevice('microphone'));
deviceButtons[1].addEventListener('click', () => void checkDevice('camera'));
showScenario();
$('disconnect').addEventListener('click', () => void disconnect());
window.addEventListener('pagehide', () => { if (session) void disconnect(); });
