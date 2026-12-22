import { useEffect, useRef, useState } from 'react';
import { DEFAULT_APPS } from '../WindowManager';
import portfolio from '../../../data/portfolio.json';

const HELP = [
  'Available commands:',
  '  help            Show this command list',
  '  whoami          About Abrar Akhunji',
  '  projects        List all 11 projects',
  '  skills          List technical skills',
  '  certs           List certifications & internships',
  '  knackhound      Quick summary of knackhound.online',
  '  open <name>     Launch an app or project by name or slug',
  '  glass <0-100>   Adjust Golden Gate Liquid Glass opacity',
  '  snow            Toggle falling frost crystals',
  '  room            Step back out to the 3D desk room',
  '  clear           Clear terminal output',
];

export default function TerminalApp({ onOpenApp, onSetGlass, onToggleSnow, onExitToRoom }) {
  const [history, setHistory] = useState([
    'Golden Gate Shell · Abrar Akhunji (Mac mini M4)',
    'Type `help` to explore apps, projects, or tweak the OS glass.',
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
    const out = [`abrar@mac-mini ~ % ${cmd}`];

    switch (head.toLowerCase()) {
      case 'help':
        out.push(...HELP);
        break;
      case 'whoami':
        out.push('Abrar Akhunji — AI/ML & Full-Stack Engineer in Ahmedabad, India.');
        out.push('Builds local AI tools, MCP routers, developer software, and native apps.');
        break;
      case 'ls':
        out.push('projects/   resume.pdf   inference-weather/   arcade/   settings.app');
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
      case 'knackhound':
        out.push('KnackHound (https://knackhound.online) — Open-source skill router & MCP server.');
        out.push('368 curated + 2,824 verified community skills · 237 Motion Playbook entries.');
        break;
      case 'vinyl':
        onOpenApp('music');
        out.push('Side A · Strick9');
        break;
      case 'open': {
        const app = DEFAULT_APPS.find((a) => a.id === arg || a.title.toLowerCase() === arg);
        const project = portfolio.projects.find((p) => p.slug === arg || p.title.toLowerCase() === arg);
        if (app) onOpenApp(app.id);
        else if (project) onOpenApp('projects', { slug: project.slug });
        else out.push('Try open Finder, open Music or open knackhound.');
        break;
      }
      case 'glass': {
        const val = Number(arg);
        if (Number.isFinite(val) && val >= 0 && val <= 100) {
          onSetGlass(0.38 + (val / 100) * 0.5);
          out.push(`Liquid Glass opacity set to ${val}%.`);
        } else {
          out.push('Usage: glass <0-100>');
        }
        break;
      }
      case 'snow':
        if (!onToggleSnow) {
          out.push('Frost needs Cinematic mode with motion enabled.');
          break;
        }
        onToggleSnow();
        out.push('Toggled frost crystal atmosphere.');
        break;
      case 'room':
        onExitToRoom();
        return;
      case 'clear':
        setHistory([]);
        return;
      default:
        out.push(`zsh: command not found: ${head}. Type \`help\`.`);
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
          abrar@mac-mini ~ %
        </label>
        <input
          id="gg-term-in"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="try: help, projects, glass 85"
          autoComplete="off"
          spellCheck={false}
        />
      </form>
    </div>
  );
}
