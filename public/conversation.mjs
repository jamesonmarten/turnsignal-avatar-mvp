export function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
  });
}

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return Math.round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
}

export function conversation({ emit, speak, now = () => performance.now(), wait = pause }) {
  let active;
  let history = [];

  function interrupt(reason = 'Interrupted') {
    if (!active) return false;
    const { controller, source, phase } = active;
    active = undefined;
    const started = now();
    controller.abort();
    emit('interrupt', { reason, source, phase, latency: Math.round(now() - started) });
    emit('phase', 'ready');
    return true;
  }

  async function send({ text, respond, source, liveSpeech = true, holdReply = false }) {
    text = text.trim();
    if (!text) return 'empty';
    interrupt('Replaced by a new turn');
    const controller = new AbortController();
    const turn = { controller, source, phase: 'thinking' };
    const { signal } = controller;
    active = turn;
    const started = now();
    emit('user', text);
    emit('phase', 'thinking');
    let timeout = setTimeout(() => controller.abort(new Error('Reply timed out. Try a shorter prompt or switch to Practice.')), 25000);

    try {
      const answer = (await respond(text, [...history], signal)).trim();
      if (active !== turn) return 'interrupted';
      signal.throwIfAborted();
      clearTimeout(timeout);
      if (!answer) throw new Error('No reply was produced. Try rephrasing.');
      emit('reply', answer);
      emit('metric', { kind: 'text', source, latency: Math.round(now() - started) });
      turn.phase = 'answering';
      emit('phase', 'answering');
      try {
        await (liveSpeech
          ? speak(answer, signal, () => {
              if (active !== turn) return;
              turn.phase = 'speaking';
              emit('phase', 'speaking');
              emit('metric', { kind: 'voice', source, latency: Math.round(now() - started) });
            })
          : holdReply && wait(2200, signal));
      } catch (error) {
        if (active !== turn) return 'interrupted';
        emit('error', error.message);
      }
      if (active !== turn) return 'interrupted';
      history = [...history, { role: 'user', text }, { role: 'assistant', text: answer }].slice(-8);
      return 'finished';
    } catch (error) {
      if (active !== turn) return 'interrupted';
      emit('error', error.message);
      return 'failed';
    } finally {
      clearTimeout(timeout);
      if (active === turn) {
        active = undefined;
        emit('phase', 'ready');
      }
    }
  }

  return {
    send, interrupt,
    reset() {
      interrupt('Session cleared');
      history = [];
    },
  };
}
