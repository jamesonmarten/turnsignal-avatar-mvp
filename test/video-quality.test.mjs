import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversationOptions, deploymentId, speakingMetrics } from '../public/video-quality.mjs';

test('uses the chosen nickname in the greeting and context without changing the selected mode', () => {
  const casual = conversationOptions('casual', ' Big Daddy ');
  assert.match(casual.context, /not a workplace exercise/);
  assert.match(casual.context, /chosen nickname is "Big Daddy"/);
  assert.equal(casual.greeting, 'Hey, Big Daddy! I’m Mira, your AI conversation partner.');
  const practice = conversationOptions('pause', '  ');
  assert.equal(practice.greeting, undefined);
  assert.match(practice.context, /deadline discussion/);
});

function event(metrics, action, role, time, interrupted = false) {
  metrics.observe({
    event_type: `conversation.${action}_speaking`,
    properties: { role, interrupted },
  }, time);
}

test('only a public embed deployment ID can initialize the player', () => {
  const valid = 'd1234567890abcdef';
  assert.equal(deploymentId(` ${valid} `), valid);
  const uuid = 'ac436b69-1b9f-45a1-9c79-12b313b9bade';
  assert.equal(deploymentId(uuid), uuid);
  for (const invalid of ['p22f53b7b4b9', '', 'd123', `${valid}/anything`, `https://example.com/${valid}`, 'sk_1234567890abcdef', `${uuid}extra`]) {
    assert.equal(deploymentId(invalid), null);
  }
});

test('reply gap counts one PAL start per user turn and ignores greeting and legacy duplicates', () => {
  const metrics = speakingMetrics();
  event(metrics, 'started', 'pal', 0);
  event(metrics, 'stopped', 'pal', 100);
  event(metrics, 'started', 'user', 200);
  event(metrics, 'stopped', 'user', 500);
  event(metrics, 'started', 'replica', 695);
  event(metrics, 'started', 'pal', 700);
  event(metrics, 'stopped', 'pal', 900);
  event(metrics, 'started', 'pal', 1000);
  assert.deepEqual(metrics.results(), { reply: { p50: 200, p95: 200, count: 1 }, barge: null });
});

test('barge-in is measured only when overlapping speech ends with a provider interruption', () => {
  const metrics = speakingMetrics();
  for (const [at, delay, interrupted] of [[0, 40, false], [1000, 120, true], [2000, 180, true]]) {
    event(metrics, 'started', 'pal', at);
    event(metrics, 'started', 'user', at + 50);
    event(metrics, 'stopped', 'pal', at + 50 + delay, interrupted);
    event(metrics, 'stopped', 'user', at + 350);
  }
  assert.deepEqual(metrics.results(), { reply: { p50: 650, p95: 650, count: 2 }, barge: { p50: 150, p95: 180, count: 2 } });
});

test('a short backchannel fully inside PAL speech is not a reply gap sample', () => {
  const metrics = speakingMetrics();
  event(metrics, 'started', 'pal', 0);
  event(metrics, 'started', 'user', 200);
  event(metrics, 'stopped', 'user', 300);
  event(metrics, 'stopped', 'pal', 450);
  event(metrics, 'started', 'pal', 600);
  assert.deepEqual(metrics.results(), { reply: null, barge: null });
});
