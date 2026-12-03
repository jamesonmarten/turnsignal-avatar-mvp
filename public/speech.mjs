export function speaker(browser) {
  return (text, signal, onStart) => new Promise((resolve, reject) => {
    const synth = browser.speechSynthesis;
    if (signal.aborted) return reject(signal.reason);
    if (!synth || !browser.SpeechSynthesisUtterance) {
      return reject(new Error('Voice playback is unavailable. You can read the reply in the transcript.'));
    }
    const voice = synth.getVoices().find(item => item.localService && /^en[-_]/i.test(item.lang));
    if (!voice) return reject(new Error('No local English voice is available. You can read the reply in the transcript.'));
    const utterance = new browser.SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.96;
    let settled = false;
    const timer = setTimeout(() => {
      finish(new Error('Voice playback timed out. The reply is still in the transcript.'));
      synth.cancel();
    }, 14000);

    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      utterance.onstart = utterance.onend = utterance.onerror = null;
      if (error) reject(error);
      else resolve();
    }
    function abort() {
      finish(signal.reason);
      synth.cancel();
    }
    utterance.onstart = onStart;
    utterance.onend = () => finish();
    utterance.onerror = event => finish(new Error(`Voice playback failed (${event.error}). The reply is still in the transcript.`));
    signal.addEventListener('abort', abort, { once: true });
    try {
      synth.speak(utterance);
    } catch (error) {
      finish(error);
    }
  });
}
