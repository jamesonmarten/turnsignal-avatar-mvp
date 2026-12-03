import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversation, median, pause } from '../public/conversation.mjs';
import { coach, modelReply } from '../public/dialogue.mjs';
import { speaker } from '../public/speech.mjs';

function harness(overrides = {}) {
  const events = [];
  let time = 10;
  const flow = conversation({
    now: () => time,
    emit: (...event) => events.push(event),
    speak: async (_, __, start) => { time += 45; start(); },
    ...overrides,
  });
  return { flow, events, advance: ms => { time += ms; } };
}

test('reports text commit and browser voice onset as two distinct timings', async () => {
  const { flow, events, advance } = harness();
  assert.equal(await flow.send({
    text: ' hello ',
    source: 'typed',
    respond(text) { assert.equal(text, 'hello'); advance(25); return 'Hi'; },
  }), 'finished');
  assert.deepEqual(events.filter(([name]) => name === 'metric').map(([, metric]) => metric), [
    { kind: 'text', latency: 25, source: 'typed' },
    { kind: 'voice', latency: 70, source: 'typed' },
  ]);
  assert.deepEqual(events.filter(([name]) => name === 'phase').map(([, value]) => value),
    ['thinking', 'answering', 'speaking', 'ready']);
  assert.equal(median([]), null);
  assert.equal(median([70, 25]), 48);
  assert.equal(median([120, 25, 70]), 70);
});

test('a late result cannot overwrite a newer turn after cancellation', async () => {
  const { flow, events } = harness();
  let resolveFirst;
  let previousSignal;
  const first = flow.send({ text: 'First', respond: (_, __, signal) => {
    previousSignal = signal;
    return new Promise(resolve => { resolveFirst = resolve; });
  } });
  const second = flow.send({ text: 'Correction', liveSpeech: false, respond: (_, history) => {
    assert.deepEqual(history, []);
    return 'Revised reply';
  } });
  assert.equal(previousSignal.aborted, true);
  resolveFirst('Stale reply');
  assert.equal(await first, 'interrupted');
  assert.equal(await second, 'finished');
  assert.deepEqual(events.filter(([name]) => name === 'reply'), [['reply', 'Revised reply']]);
});

test('speech interruption synchronously cancels playback and reset erases completed context', async () => {
  let utterance;
  let cancels = 0;
  const browser = {
    speechSynthesis: {
      getVoices: () => [{ localService: false, lang: 'en-US' }, { localService: true, lang: 'en-GB' }],
      speak: item => { utterance = item; item.onstart(); },
      cancel: () => { cancels++; },
    },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
  };
  const { flow, events } = harness({ speak: speaker(browser) });
  await flow.send({ text: 'Remember this', respond: () => 'OK', liveSpeech: false });
  const reply = flow.send({ text: 'Another turn', respond: (_, history) => {
    assert.equal(history[0].text, 'Remember this');
    return 'Speaking now';
  } });
  await Promise.resolve();
  assert.equal(utterance.lang, 'en-GB');
  assert.equal(flow.interrupt(), true);
  assert.equal(cancels, 1);
  assert.equal(utterance.onstart, null);
  assert.equal(await reply, 'interrupted');
  assert.ok(events.some(([name, data]) => name === 'interrupt' && data.phase === 'speaking'));
  flow.reset();
  await flow.send({ text: 'New session', liveSpeech: false, respond: (_, history) => {
    assert.deepEqual(history, []);
    return 'New reply';
  } });
});

test('model failures are visible and missing local voices preserve the text without a voice metric', async () => {
  const { flow, events } = harness({ speak: speaker({}) });
  assert.equal(await flow.send({ text: 'x', respond: () => '' }), 'failed');
  assert.equal(await flow.send({ text: 'x', respond: () => 'Read me' }), 'finished');
  assert.match(events[2][1], /No reply/);
  assert.ok(events.some(([name, data]) => name === 'error' && /Voice playback is unavailable/.test(data)));
  assert.deepEqual(events.filter(([name]) => name === 'metric').map(([, data]) => data.kind), ['text']);
});

test('the replay hold can be cancelled without waiting for its full duration', async () => {
  const { flow } = harness({ wait: (_, signal) => pause(10000, signal) });
  const reply = flow.send({ text: 'Replay', source: 'replay', respond: () => 'Replay reply', liveSpeech: false, holdReply: true });
  await Promise.resolve();
  assert.equal(flow.interrupt(), true);
  assert.equal(await reply, 'interrupted');
});

test('practice routes a correction to the intended audience and uses context for revisions', () => {
  assert.match(coach('Actually, I need to say that to a customer, not my manager.', []), /For a customer/);
  assert.match(coach('Make it shorter', [{ role: 'user', text: 'It is for my team.' }]), /with your team/);
});

test('local AI clones its system session and discards the turn even after a generation error', async () => {
  const controller = new AbortController();
  let destroyed = 0;
  const session = {
    async clone(options) {
      assert.equal(options.signal, controller.signal);
      return {
        async prompt(input, options) {
          assert.equal(JSON.parse(input).latestUserTurn, 'latest');
          assert.equal(JSON.parse(input).priorTurns.length, 6);
          assert.equal(options.signal, controller.signal);
          throw new Error('Model rejected turn');
        },
        destroy() { destroyed++; },
      };
    },
  };
  await assert.rejects(modelReply(session, 'latest', Array(8).fill({ role: 'user', text: 'old' }), controller.signal),
    /Model rejected turn/);
  assert.equal(destroyed, 1);
});
