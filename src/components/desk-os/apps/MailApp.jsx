import { useState } from 'react';
import { Copy, Send } from 'lucide-react';
import { EMAIL } from '../../../patchbay/chromeContent';

export default function MailApp() {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [notice, setNotice] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText([EMAIL, subject, body].join('\n\n'));
      setNotice('Draft copied.');
    } catch {
      setNotice('Select the text above to copy your draft.');
    }
  }
  return (
    <div className="gg-pane gg-mail" onInput={() => setNotice('')}>
      <h2>New message</h2>
      <p>
        To <strong>{EMAIL}</strong>
      </p>
      <input
        aria-label="Subject"
        placeholder="Subject"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
      />
      <textarea
        aria-label="Message"
        placeholder="Hi Abrar…"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="gg-actions">
        <a
          className="gg-btn gg-btn-primary"
          href={
            'mailto:' +
            EMAIL +
            '?subject=' +
            encodeURIComponent(subject) +
            '&body=' +
            encodeURIComponent(body)
          }
        >
          <Send size={15} />
          Open email app
        </a>
        <button className="gg-btn" onClick={copy}>
          <Copy size={15} />
          Copy draft
        </button>
      </div>
      <p role="status" className="gg-meta">
        {notice || 'Review and send this draft in your email app.'}
      </p>
    </div>
  );
}
