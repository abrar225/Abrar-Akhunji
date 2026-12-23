import { useEffect, useRef, useState } from 'react';
import { DEFAULT_APPS, findApp } from '../WindowManager';
import portfolio from '../../../data/portfolio.json';

const HELP = [
  '  whoami          About Abrar Akhunji',
  '  projects        List every project',
  '  skills          List technical skills',
  '  certs           List certificates and internships',
  '  apps            List the places on the bridge',
  '  open <name>     Open an app or a project',
  '  time <0-24>     Move the sun, or `time live`',
  '  fog <0-100>     Roll the fog in or out',
  '  glass <0-100>   Make windows clearer or more solid',
  '  room            Step back into the studio',
  '  clear           Clear the screen',
];
const percent = (text) => (/^\d{1,3}$/.test(text) && Number(text) <= 100 ? Number(text) / 100 : null);

export default function TerminalApp({ onOpenApp, onSetGlass, onSetMist, onSetHour, onExitToRoom }) {
  const [history, setHistory] = useState([
    'Engine Room, under the bridge.',
    'Type `help` to see what it can do.',
  ]);
  const [input, setInput] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [history]);

  function run(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    const [head, ...rest] = cmd.split(/\s+/);
    const arg = rest.join(' ').toLowerCase();
    const out = [`bay % ${cmd}`];

    switch (head.toLowerCase()) {
      case 'help':
        out.push(...HELP);
        break;
      case 'whoami':
        out.push('Abrar Akhunji — AI/ML & Full-Stack Engineer in Ahmedabad, India.');
        out.push('I build local AI tools, developer software, and native apps.');
        break;
      case 'ls':
        out.push('projects/   articles/   resume.pdf   music/');
        break;
      case 'projects':
        out.push(...portfolio.projects.map((p) => `  ${p.slug.padEnd(20)} ${p.category} · ${p.year}`));
        break;
      case 'skills':
        out.push(...portfolio.skills.map((s) => `  ${s.t}: ${s.d}`));
        break;
      case 'certs':
        out.push(...portfolio.certifications.map((c) => `  - ${c.title} (${c.desc})`));
        break;
      case 'apps':
        out.push(...DEFAULT_APPS.map(({ title, about }) => `  ${title.padEnd(14)} ${about}`));
        break;
      case 'vinyl':
        onOpenApp('music');
        out.push('Side A · Strick9');
        break;
      case 'open': {
        const app = findApp(arg);
        const project = portfolio.projects.find((p) => p.slug === arg || p.title.toLowerCase() === arg);
        if (project) onOpenApp('projects', { slug: project.slug });
        else if (app) onOpenApp(app.id);
        else out.push('Try `open shipyard`, `open music` or `open packetlark`.');
        break;
      }
      case 'glass': {
        const amount = percent(arg);
        if (amount === null) out.push('Usage: glass <0-100>');
        else {
          onSetGlass(0.62 + amount * 0.38);
          out.push(`Window glass at ${arg}%.`);
        }
        break;
      }
      case 'fog': {
        const amount = percent(arg);
        if (amount === null) out.push('Usage: fog <0-100>');
        else {
          onSetMist(amount);
          out.push(amount > 0.6 ? 'Foghorns on.' : 'Visibility is good.');
        }
        break;
      }
      case 'time': {
        const hour = Number(arg);
        if (arg === 'live') {
          onSetHour(null);
          out.push('Following the clock in Ahmedabad.');
        } else if (arg && hour >= 0 && hour <= 24) {
          onSetHour(hour % 24);
          out.push(`The bay is at ${arg}:00.`);
        } else out.push('Usage: time <0-24>, or `time live`');
        break;
      }
      case 'room':
        onExitToRoom();
        return;
      case 'clear':
        setHistory([]);
        return;
      default:
        out.push(`No such command: ${head}. Type \`help\` for the list.`);
    }

    setHistory((prev) => [...prev, ...out]);
  }

  function submit(e) {
    e.preventDefault();
    run(input);
    setInput('');
  }

  return (
    <div className="gg-terminal">
      <div className="gg-terminal-log" role="log" aria-live="polite">
        {history.map((line, i) => (
          <pre key={i}>{line}</pre>
        ))}
        <div ref={endRef} />
      </div>
      <form className="gg-terminal-form" onSubmit={submit}>
        <label htmlFor="gg-term-in" className="gg-term-prompt">
          bay %
        </label>
        <input
          id="gg-term-in"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="help"
          autoComplete="off"
          spellCheck={false}
        />
      </form>
    </div>
  );
}
