import { deploymentId, scenarios, speakingMetrics } from './video-quality.mjs';

const $ = id => document.getElementById(id);
const form = $('video-form');
const input = $('deployment');
const scenario = $('scenario');
const container = $('video-call');
const status = $('video-status');
let session;
let sdk;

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
  input.disabled = scenario.disabled = $('connect').disabled = value;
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
  const id = deploymentId(input.value);
  if (!id) {
    status.textContent = 'Enter a public Tavus Embed deployment ID (not a URL, PAL ID, or API key).';
    input.focus();
    return;
  }
  const current = { metrics: speakingMetrics(), connected: false };
  session = current;
  busy(true);
  renderMetrics(current.metrics);
  status.textContent = 'Loading the Tavus video player…';
  try {
    await loadEmbed();
    if (session !== current) return;
    const embed = document.createElement('tavus-embed');
    current.embed = embed;
    embed.setAttribute('deployment-id', id);
    embed.setAttribute('conversational-context', scenarios[scenario.value].context);
    embed.setAttribute('camera-on-start', 'off');
    embed.setAttribute('override-config', JSON.stringify({
      customization: { conversation: { unique_memory_tag: false } },
    }));

    function on(event, handler) {
      embed.addEventListener(`tavus:${event}`, ({ detail }) => {
        if (session === current) handler(detail);
      });
    }
    on('ready', () => {
      clearTimeout(current.timer);
      status.textContent = 'Room ready. Use the player’s Start button to check devices and join.';
    });
    on('conversation-started', () => {
      current.connected = true;
      current.metrics = speakingMetrics();
      renderMetrics(current.metrics);
      status.textContent = 'Live call connected. Speak naturally; no push-to-talk required.';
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

function showScenario() {
  $('scenario-instructions').textContent = scenarios[scenario.value].instructions;
}

scenario.addEventListener('change', showScenario);
showScenario();
$('disconnect').addEventListener('click', () => void disconnect());
window.addEventListener('pagehide', () => { if (session) void disconnect(); });
