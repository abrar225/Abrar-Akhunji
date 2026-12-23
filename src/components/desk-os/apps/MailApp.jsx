import { useRef, useState } from 'react';
import { contactMailto, letterErrors } from '../../../patchbay/contactContent';
import { checkLetter, deliverLetter } from '../../../patchbay/letterDelivery';
import { EMAIL } from '../../../patchbay/chromeContent';

const empty = { name: '', email: '', message: '' };

export default function MailApp() {
  const [letter, setLetter] = useState(empty);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('writing');
  const form = useRef(null);

  function change({ target }) {
    setLetter({ ...letter, [target.name]: target.value });
    if (errors[target.name]) setErrors({ ...errors, [target.name]: undefined });
    if (status !== 'sending') setStatus('writing');
  }

  function show(found) {
    setErrors(found);
    form.current.elements[['message', 'name', 'email'].find((name) => found[name])]?.focus();
  }

  async function send(event) {
    event.preventDefault();
    if (status === 'sending') return;
    const found = checkLetter(letter);
    if (Object.keys(found).length) return show(found);
    setStatus('sending');
    const result = await deliverLetter({ ...letter, website: '' });
    if (result.sent) {
      setLetter(empty);
      return setStatus('sent');
    }
    setStatus(result.problem ?? 'writing');
    if (result.errors) show(result.errors);
  }

  const field = (name, label, props) => {
    const Tag = name === 'message' ? 'textarea' : 'input';
    return (
      <div className={`gg-field gg-field-${name}`}>
        <label htmlFor={`gull-${name}`}>{label}</label>
        <Tag id={`gull-${name}`} name={name} value={letter[name]} onChange={change} aria-invalid={errors[name] ? true : undefined}
          aria-describedby={errors[name] ? `gull-${name}-error` : undefined} {...props} />
        {errors[name] && <span id={`gull-${name}-error`} className="gg-error">{errors[name]}</span>}
      </div>
    );
  };

  return (
    <form className="gg-pane gg-mail" ref={form} onSubmit={send} noValidate>
      <p className="gg-to">To <strong>{EMAIL}</strong></p>
      {field('message', 'Message', { maxLength: 5000 })}
      <div className="gg-pair">
        {field('name', 'Your name', { autoComplete: 'name', maxLength: 100 })}
        {field('email', 'Your email', { type: 'email', autoComplete: 'email', maxLength: 254 })}
      </div>
      <div className="gg-actions">
        <button type="submit" className="gg-btn gg-btn-primary" disabled={status === 'sending'}>{status === 'sending' ? 'Sending…' : 'Send'}</button>
        <a className="gg-btn" href={contactMailto(EMAIL, undefined, letter)}>Open email app</a>
      </div>
      <p role="status">{status === 'sent' ? 'Sent. It went straight to my inbox.' : (status === 'failed' || status === 'busy') && letterErrors[status]}</p>
    </form>
  );
}
