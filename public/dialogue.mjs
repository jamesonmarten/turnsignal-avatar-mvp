export const opening = 'I’m Mira, an AI practice partner. Pick a situation or tell me what you want to rehearse.';

export const samples = [
  { title: 'Push back on a deadline', text: 'My manager wants the report by Friday, but I need more time.' },
  { title: 'Work through a pause', text: 'I need to raise a concern… but I’m not sure how to start.' },
  { title: 'Correct me mid-reply', text: 'Actually, I need to say that to a customer, not my manager.' },
];

export const replay = {
  pause: {
    parts: ['I need to tell my team…', 'I need to tell my team that Friday isn’t realistic.'],
    answer: 'Lead with the constraint, then offer a choice: “I can send the summary Friday, or the full report Monday.”',
  },
  interrupt: {
    parts: ['Help me explain the delay to my manager.'],
    answer: 'Start with the date, then explain which part of the work is still uncertain.',
    correction: 'Actually, it’s for a customer.',
    revised: 'Then lead with the impact: “Your delivery is moving to Monday. I’ll send you an update by Friday afternoon.”',
  },
};

const audiences = /\b(customer|client|manager|team|coworker|colleague)\b/gi;

export function coach(text, history) {
  const audience = [...text.split(/,\s*not\b/i)[0].matchAll(audiences)].at(-1)?.[0].toLowerCase()
    ?? history.findLast(item => item.role === 'user' && [...item.text.matchAll(audiences)].length)
      ?.text.match(audiences)?.at(-1)?.toLowerCase()
    ?? 'other person';
  if (/\b(shorter|too long|more concise)\b/i.test(text) && history.length) {
    return `Try two sentences with your ${audience}: “Here’s what’s changing. Here’s what I can do next.”`;
  }
  if (/\b(actually|correction|instead)\b/i.test(text) && /^(client|customer)$/.test(audience)) {
    return 'For a customer, lead with the impact, not the internal reason. Give the new date and say when they’ll next hear from you.';
  }
  if (/\b(deadline|friday|delay|late|more time)\b/i.test(text)) {
    return `Give your ${audience} two concrete choices: a smaller deliverable on the original date, or the full version later. Try saying it in one sentence.`;
  }
  if (/\b(concern|feedback|disagree|difficult|conflict)\b/i.test(text)) {
    return `Start with something your ${audience} can verify, then describe its impact. Try: “I noticed the plan changed after we agreed on it. Can we compare what each of us understood?”`;
  }
  if (/\b(nervous|worried|not sure|hesitat)\w*\b/i.test(text)) {
    return 'Try just the opening line first. “I’d like to talk through something before we decide.” Leave a beat after that and see how it feels.';
  }
  return 'Let’s make this concrete. Say who you’re talking to, what needs to change, and what you want them to do next.';
}

export async function modelReply(session, text, history, signal) {
  const turn = await session.clone({ signal });
  try {
    return await turn.prompt(JSON.stringify({
      priorTurns: history.slice(-6), latestUserTurn: text,
    }), { signal });
  } finally {
    turn.destroy();
  }
}
