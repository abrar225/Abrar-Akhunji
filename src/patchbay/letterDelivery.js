import { letterEndpoint, letterErrors } from './contactContent';

export function checkLetter({ name, email, message }) {
  const errors = {};
  if (!name.trim()) errors.name = letterErrors.name;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) errors.email = letterErrors.email;
  if (message.trim().length < 10) errors.message = letterErrors.message;
  return errors;
}

export async function deliverLetter(letter) {
  try {
    const response = await fetch(letterEndpoint, {
      method: 'POST', headers: { Accept: 'application/json' }, body: new URLSearchParams(letter), signal: AbortSignal.timeout(25_000),
    });
    const reply = await response.json();
    if (reply.ok === true) return { sent: true };
    if (reply.result === 'incomplete') return { errors: Object.fromEntries(reply.fields.map(name => [name, letterErrors[name]])) };
    return { problem: reply.result === 'busy' ? 'busy' : 'failed' };
  } catch { return { problem: 'failed' }; }
}
