import { avatars, conversationOptions, defaultCallSeconds, deploymentId, estimateTokens, formatClock, plans, scenarios, speakingMetrics, usageMeter } from './video-quality.mjs';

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
const deploymentInfo = new Map();
// Change to plans.growth or plans.business to match your Tavus plan.
const ratePerMinute = plans.builder;

function fetchDeployment(id) {
  if (!deploymentInfo.has(id)) {
    const request = fetch(`https://tavusapi.com/v2/deployments/${encodeURIComponent(id)}/init`)
      .then(response => (response.ok ? response.json() : null))
      .catch(() => null);
    deploymentInfo.set(id, request);
  }
  return deploymentInfo.get(id);
}

async function showDeployment() {
  const id = deploymentId(input.value);
  const limits = $('call-limits');
  if (!id) {
    limits.textContent = '';
    return;
  }
  const info = await fetchDeployment(id);
  if (deploymentId(input.value) !== id) return;
  const max = info?.limits?.max_call_duration ?? defaultCallSeconds;
  const daily = info?.limits?.daily_call_limit_per_user;
  limits.textContent = `Calls last up to ${formatClock(max)}${daily ? `, ${daily} per day` : ''}. A countdown shows the time left, and the avatar wraps up before time runs out.`;
}

function loadThumbnails() {
  for (const key of Object.keys(avatars)) {
    const id = deploymentId(avatarId(key));
    if (!id) continue;
    void fetchDeployment(id).then(info => {
      const url = info?.replica_thumbnail_image_url;
      if (!url?.startsWith('https://')) return;
      const img = $(`thumb-${key}`);
      img.src = url;
      img.hidden = false;
    });
  }
}

function startClock(current, maxSeconds) {
  const bar = $('call-bar');
  const startedAt = performance.now();
  let wrapped = false;
  current.elapsed = () => (performance.now() - startedAt) / 1000;
  bar.hidden = false;
  function tick() {
    const elapsed = current.elapsed();
    const left = maxSeconds - elapsed;
    $('call-clock').textContent = formatClock(elapsed);
    $('call-remaining').textContent = `${formatClock(left)} left`;
    $('call-progress').style.width = `${Math.min(100, elapsed / maxSeconds * 100)}%`;
    bar.toggleAttribute('data-warn', left <= 60);
    bar.toggleAttribute('data-critical', left <= 20);
    if (!wrapped && left <= 45) {
      wrapped = true;
      status.textContent = `Under a minute left. ${current.avatarName} will wrap up.`;
      send(current, {
        event_type: 'conversation.append_llm_context',
        properties: { context: 'This call ends automatically in about 40 seconds. Finish your current thought, briefly wrap up, and say a warm goodbye. Mention they can start a new call to keep talking.' },
      });
    }
  }
  tick();
  current.clock = setInterval(tick, 1000);
  current.costLog = setInterval(() => logUsage(current, 'running'), 15000);
}

function stopClock(current) {
  clearInterval(current.clock);
  clearInterval(current.costLog);
  current.clock = current.costLog = undefined;
}

function send(current, message) {
  try {
    if (typeof current.embed?.sendMessage === 'function') current.embed.sendMessage(message);
  } catch (error) {
    console.warn('[Turnsignal] Could not send message to the call', error);
  }
}

function logUsage(current, label) {
  if (!current.elapsed) return;
  const report = current.usage.report(current.elapsed());
  console.groupCollapsed(`[Turnsignal] ${label}: ${report.elapsed} · $${report.costUsd.toFixed(3)} · $${report.costPerMinuteUsd.toFixed(3)}/min · ~${report.estTokensPerMinute} tokens/min`);
  console.table(report);
  console.info(`Cost uses Tavus pay-as-you-go at $${ratePerMinute}/min (30 s minimum, 6 s rounding); plan minutes are billed first. Tokens are estimates from transcripts (~4 chars/token); Tavus does not report actual LLM tokens to the browser.`);
  console.groupEnd();
}

function addTranscript(current, role, text) {
  if (!text?.trim()) return;
  const item = document.createElement('li');
  const who = document.createElement('b');
  who.textContent = role === 'user' ? 'You: ' : `${current.avatarName}: `;
  item.append(who, text);
  $('transcript').append(item);
  $('transcript-panel').hidden = false;
  item.scrollIntoView({ block: 'nearest' });
}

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
  if (current.clock) {
    logUsage(current, 'call summary');
    stopClock(current);
  }
  $('call-bar').hidden = true;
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
      : `${avatar.name} needs a Tavus deployment. Publish an Embed with a ${avatarKey === 'cole' ? 'male' : 'female'} face in PAL Maker, then paste its deployment ID here. It is saved in this browser.`;
    input.focus();
    return;
  }
  const { context, greeting } = conversationOptions(scenario.value, nickname.value, avatarKey);
  const current = {
    metrics: speakingMetrics(),
    usage: usageMeter({ rate: ratePerMinute, contextTokens: estimateTokens(context) }),
    connected: false,
    avatarName: avatar.name,
  };
  const limits = fetchDeployment(id);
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
    on('conversation-started', async () => {
      current.connected = true;
      $('transcript').replaceChildren();
      const max = (await limits)?.limits?.max_call_duration ?? defaultCallSeconds;
      if (session !== current || !current.connected) return;
      startClock(current, max);
      console.info(`[Turnsignal] Call started with ${avatar.name}. Max ${formatClock(max)}. Usage logs every 15 s.`);
      current.metrics = speakingMetrics();
      renderMetrics(current.metrics);
      status.textContent = `Live with ${avatar.name}. Just talk; interrupt anytime.`;
    });
    on('conversation-ended', () => {
      current.connected = false;
      if (current.clock) {
        logUsage(current, 'call summary');
        stopClock(current);
      }
      $('call-bar').hidden = true;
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
      current.usage.observe(detail);
      if (detail?.event_type === 'conversation.utterance') addTranscript(current, detail.properties?.role, detail.properties?.speech);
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

const savedKey = key => `turnsignal:deployment:${key}`;

function storedId(key) {
  try { return deploymentId(localStorage.getItem(savedKey(key)) ?? ''); } catch { return null; }
}

function saveId(key, id) {
  try {
    if (id && id !== avatars[key].deploymentId) localStorage.setItem(savedKey(key), id);
    else localStorage.removeItem(savedKey(key));
  } catch {}
}

// A ?cole=<id> or ?mira=<id> link attaches a deployment to that avatar in this browser.
for (const key of Object.keys(avatars)) {
  const id = deploymentId(new URLSearchParams(location.search).get(key) ?? '');
  if (id) saveId(key, id);
}

const avatarId = key => storedId(key) ?? avatars[key].deploymentId;

function showAvatar() {
  input.value = avatarId(selectedAvatar());
  void showDeployment();
}

function showScenario() {
  $('scenario-instructions').textContent = scenarios[scenario.value].instructions;
}

scenario.addEventListener('change', showScenario);
avatarInputs.forEach(radio => radio.addEventListener('change', showAvatar));
showAvatar();
loadThumbnails();
input.addEventListener('change', () => {
  const id = deploymentId(input.value);
  if (id || !input.value.trim()) saveId(selectedAvatar(), id);
  void showDeployment();
  loadThumbnails();
});
deviceButtons[0].addEventListener('click', () => void checkDevice('microphone'));
deviceButtons[1].addEventListener('click', () => void checkDevice('camera'));
showScenario();
$('disconnect').addEventListener('click', () => void disconnect());
window.addEventListener('pagehide', () => { if (session) void disconnect(); });
