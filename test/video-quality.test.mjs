import assert from 'node:assert/strict';
import { test } from 'node:test';
import { billedSeconds, conversationOptions, deploymentId, formatClock, speakingMetrics, usageMeter } from '../public/video-quality.mjs';

test('uses the chosen nickname and avatar in the greeting and context without changing the selected mode', () => {
  const casual = conversationOptions('casual', ' Big Daddy ');
  assert.match(casual.context, /Your name is Mira\./);
  assert.match(casual.context, /not a workplace exercise/);
  assert.match(casual.context, /chosen nickname is "Big Daddy"/);
  assert.equal(casual.greeting, 'Hey, Big Daddy! I’m Mira. What’s on your mind?');
  const male = conversationOptions('pause', '  ', 'cole');
  assert.equal(male.greeting, 'Hey! I’m Cole. What’s on your mind?');
  assert.match(male.context, /Your name is Cole\..*deadline discussion/);
  assert.doesNotMatch(male.context, /nickname/);
});

test('every mode tells the avatar to engage on political topics and use live video', () => {
  for (const mode of ['casual', 'camera']) {
    const { context } = conversationOptions(mode, '', 'cole');
    assert.match(context, /Never refuse or deflect a topic because it is political/);
    assert.match(context, /Israel and Palestine, Gaza, Taiwan/);
    assert.match(context, /what the live video actually shows/);
  }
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

test('billing applies the 30-second minimum and 6-second rounding', () => {
  assert.equal(billedSeconds(0), 0);
  assert.equal(billedSeconds(4), 30);
  assert.equal(billedSeconds(62), 60);
  assert.equal(billedSeconds(64), 66);
  assert.equal(formatClock(299.2), '5:00');
  assert.equal(formatClock(-3), '0:00');
});

test('usage meter estimates cost and grows LLM input with conversation history', () => {
  const meter = usageMeter({ rate: 0.35, contextTokens: 100 });
  const say = (role, speech) => meter.observe({ event_type: 'conversation.utterance', properties: { role, speech } });
  say('user', 'a'.repeat(40));
  say('replica', 'b'.repeat(80));
  say('user', 'c'.repeat(40));
  say('replica', 'd'.repeat(40));
  meter.observe({ event_type: 'conversation.started_speaking', properties: { role: 'user' } });
  const report = meter.report(120);
  assert.equal(report.avatarTurns, 2);
  assert.equal(report.estLlmInputTokens, 110 + 140);
  assert.equal(report.estLlmTotalTokens, 250 + 30);
  assert.equal(report.estTokensPerMinute, 140);
  assert.equal(report.costUsd, 0.7);
  assert.equal(report.costPerMinuteUsd, 0.35);
});
