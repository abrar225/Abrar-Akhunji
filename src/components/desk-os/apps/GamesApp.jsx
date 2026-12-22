import { useEffect, useRef, useState } from 'react';
import { Bomb, Gamepad2, Keyboard, RotateCcw } from 'lucide-react';

const MINE_SIZE = 7;
const MINE_COUNT = 8;

function makeBoard() {
  const cells = Array.from({ length: MINE_SIZE * MINE_SIZE }, (_, i) => ({
    i,
    mine: false,
    open: false,
    flag: false,
    adj: 0,
  }));
  let placed = 0;
  while (placed < MINE_COUNT) {
    const idx = Math.floor(Math.random() * cells.length);
    if (!cells[idx].mine) {
      cells[idx].mine = true;
      placed += 1;
    }
  }
  const neighbors = (idx) => {
    const r = Math.floor(idx / MINE_SIZE);
    const c = idx % MINE_SIZE;
    const list = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < MINE_SIZE && nc >= 0 && nc < MINE_SIZE) list.push(nr * MINE_SIZE + nc);
      }
    }
    return list;
  };
  for (const cell of cells) {
    if (!cell.mine) cell.adj = neighbors(cell.i).filter((n) => cells[n].mine).length;
  }
  return { cells, neighbors };
}

function SignalMines({ onActivity }) {
  const [flagging, setFlagging] = useState(false);
  const [board, setBoard] = useState(makeBoard);
  const [status, setStatus] = useState('playing');

  function reset() {
    setBoard(makeBoard());
    setStatus('playing');
    onActivity?.('Signal Mines · Fresh grid');
  }

  function reveal(idx) {
    if (status !== 'playing') return;
    const next = board.cells.map((c) => ({ ...c }));
    const cell = next[idx];
    if (cell.open || cell.flag) return;
    if (cell.mine) {
      next.forEach((c) => {
        if (c.mine) c.open = true;
      });
      setBoard({ ...board, cells: next });
      setStatus('lost');
      onActivity?.('Signal Mines · Signal hit', 'close');
      return;
    }
    const queue = [idx];
    while (queue.length) {
      const cur = next[queue.pop()];
      if (cur.open || cur.mine || cur.flag) continue;
      cur.open = true;
      if (cur.adj === 0) queue.push(...board.neighbors(cur.i));
    }
    const safeLeft = next.filter((c) => !c.mine && !c.open).length;
    setBoard({ ...board, cells: next });
    if (safeLeft === 0) {
      setStatus('won');
      onActivity?.('Signal Mines · Grid cleared!', 'success');
    }
  }

  function flag(e, idx) {
    e.preventDefault();
    if (status !== 'playing') return;
    const next = board.cells.map((c) => (c.i === idx && !c.open ? { ...c, flag: !c.flag } : c));
    setBoard({ ...board, cells: next });
  }

  return (
    <div className="gg-game">
      <div className="gg-game-bar">
        <span>
          {status === 'won' ? 'Cleared!' : status === 'lost' ? 'Mine triggered' : `${MINE_COUNT} signals`}
        </span>
        <button type="button" className="gg-btn" onClick={reset}>
          <RotateCcw size={13} /> New
        </button>
      </div>
      <button className="gg-btn" aria-pressed={flagging} onClick={() => setFlagging(!flagging)}>
        {flagging ? 'Flagging tiles' : 'Flag mode'}
      </button>
      <div className="gg-mines" style={{ gridTemplateColumns: `repeat(${MINE_SIZE}, 1fr)` }}>
        {board.cells.map((cell) => (
          <button
            key={cell.i}
            type="button"
            className="gg-mine-cell"
            data-open={cell.open}
            data-mine={cell.open && cell.mine}
            onClick={(e) => (flagging ? flag(e, cell.i) : reveal(cell.i))}
            onContextMenu={(e) => flag(e, cell.i)}
            aria-label={
              cell.open
                ? cell.mine
                  ? 'Mine'
                  : `${cell.adj} adjacent`
                : cell.flag
                  ? 'Flagged'
                  : 'Hidden tile'
            }
          >
            {cell.open ? (cell.mine ? '✦' : cell.adj || '') : cell.flag ? '⚑' : ''}
          </button>
        ))}
      </div>
    </div>
  );
}

const GRID = 16;

function TerminalSnake({ active, onActivity }) {
  const [snake, setSnake] = useState([
    { x: 7, y: 8 },
    { x: 6, y: 8 },
  ]);
  const [food, setFood] = useState({ x: 12, y: 8 });
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);
  const dir = useRef({ x: 1, y: 0 });
  const queued = useRef(null);

  function steer(name) {
    const vector = {
      Up: { x: 0, y: -1 },
      Down: { x: 0, y: 1 },
      Left: { x: -1, y: 0 },
      Right: { x: 1, y: 0 },
    }[name];
    if (!vector || (vector.x === -dir.current.x && vector.y === -dir.current.y)) return;
    queued.current = vector;
    setRunning(true);
  }
  useEffect(() => {
    if (!active) return;
    const onKey = (e) => {
      if (!e.key.startsWith('Arrow') || e.target.closest?.('input,textarea,select')) return;
      e.preventDefault();
      steer(e.key.slice(5));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  useEffect(() => {
    if (!active || !running || dead) return;
    const id = setTimeout(() => {
      dir.current = queued.current || dir.current;
      queued.current = null;
      const head = {
        x: (snake[0].x + dir.current.x + GRID) % GRID,
        y: (snake[0].y + dir.current.y + GRID) % GRID,
      };
      const ate = head.x === food.x && head.y === food.y;
      const body = ate ? snake : snake.slice(0, -1);
      if (body.some((c) => c.x === head.x && c.y === head.y)) {
        setDead(true);
        setRunning(false);
        onActivity('Snake · Score ' + score, 'close');
        return;
      }
      const next = [head, ...body];
      setSnake(next);
      if (ate) {
        setScore(score + 10);
        onActivity('Snake · Score ' + (score + 10), 'pop');
        const free = Array.from({ length: GRID * GRID }, (_, i) => ({
          x: i % GRID,
          y: Math.floor(i / GRID),
        })).filter((cell) => !next.some((c) => c.x === cell.x && c.y === cell.y));
        if (free.length) setFood(free[Math.floor(Math.random() * free.length)]);
        else {
          setRunning(false);
          setDead(true);
          onActivity('Snake · Board cleared', 'success');
        }
      }
    }, 150);
    return () => clearTimeout(id);
  }, [snake, active, running, dead, food, score, onActivity]);

  function reset() {
    setSnake([
      { x: 7, y: 8 },
      { x: 6, y: 8 },
    ]);
    dir.current = { x: 1, y: 0 };
    queued.current = null;
    setFood({ x: 12, y: 8 });
    setScore(0);
    setDead(false);
    setRunning(true);
  }

  const snakeSet = new Set(snake.map((s) => `${s.x},${s.y}`));

  return (
    <div className="gg-game">
      <div className="gg-game-bar">
        <span>
          Score: <strong>{score}</strong>{' '}
          {snake.length === GRID * GRID
            ? '· Cleared'
            : dead
              ? '· Crashed'
              : !running
                ? '· Press arrow keys'
                : ''}
        </span>
        <button type="button" className="gg-btn" onClick={reset}>
          <RotateCcw size={13} /> {dead ? 'Retry' : 'Start'}
        </button>
      </div>
      <div className="gg-actions">
        {['Left', 'Up', 'Down', 'Right'].map((name, i) => (
          <button className="gg-btn" key={name} aria-label={name} onClick={() => steer(name)}>
            {'←↑↓→'[i]}
          </button>
        ))}
      </div>
      <div className="gg-snake" style={{ gridTemplateColumns: `repeat(${GRID}, 1fr)` }}>
        {Array.from({ length: GRID * GRID }, (_, idx) => {
          const x = idx % GRID;
          const y = Math.floor(idx / GRID);
          const isSnake = snakeSet.has(`${x},${y}`);
          const isFood = food.x === x && food.y === y;
          return <span key={idx} data-snake={isSnake} data-food={isFood} />;
        })}
      </div>
    </div>
  );
}

const PROMPTS = [
  'local inference beats latency round trips when memory bandwidth is predictable',
  'evidence gated routing refuses to guess when no verified skill matches the brief',
  'baked cycles projection keeps real room parallax smooth inside a browser frame',
];

function TokenTyper({ onActivity }) {
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState(null);
  const [wpm, setWpm] = useState(null);
  const target = PROMPTS[index];

  function handleChange(val) {
    if (!startedAt && val.length > 0) setStartedAt(performance.now());
    setTyped(val);
    if (val === target && startedAt) {
      const mins = Math.max(0.01, (performance.now() - startedAt) / 60000);
      const result = Math.round(target.split(/\s+/).length / mins);
      setWpm(result);
      onActivity?.(`Token Typer · ${result} WPM`, 'success');
    }
  }

  function nextPrompt() {
    setIndex((i) => (i + 1) % PROMPTS.length);
    setTyped('');
    setStartedAt(null);
    setWpm(null);
  }

  return (
    <div className="gg-game gg-typer">
      <div className="gg-game-bar">
        <span>{wpm ? `${wpm} WPM · Exact match!` : 'Type the systems line below'}</span>
        <button type="button" className="gg-btn" onClick={nextPrompt}>
          <RotateCcw size={13} /> Next line
        </button>
      </div>
      <p className="gg-typer-target">
        {[...target].map((ch, i) => {
          const state = i >= typed.length ? 'idle' : typed[i] === ch ? 'ok' : 'err';
          return (
            <span key={i} data-state={state}>
              {ch}
            </span>
          );
        })}
      </p>
      <input
        type="text"
        className="gg-typer-input"
        value={typed}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Start typing here…"
        aria-label="Typing game input"
        autoComplete="off"
        spellCheck={false}
      />
    </div>
  );
}

const GAMES = [
  { id: 'mines', label: 'Signal Mines', icon: Bomb },
  { id: 'snake', label: 'Terminal Snake', icon: Gamepad2 },
  { id: 'typer', label: 'Token Typer', icon: Keyboard },
];

export default function GamesApp({ active, onActivity }) {
  const [game, setGame] = useState('mines');

  return (
    <div className="gg-split">
      <aside className="gg-sidebar" aria-label="Mini games">
        <p className="gg-side-label">Arcade</p>
        {GAMES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className="gg-side-item"
            data-active={game === id}
            onClick={() => setGame(id)}
          >
            <span className="gg-side-badge" data-tint="orange">
              <Icon size={13} />
            </span>
            <span>{label}</span>
          </button>
        ))}
      </aside>
      <div className="gg-pane">
        <div hidden={game !== 'mines'}>
          <SignalMines onActivity={onActivity} />
        </div>
        <div hidden={game !== 'snake'}>
          <TerminalSnake active={active && game === 'snake'} onActivity={onActivity} />
        </div>
        <div hidden={game !== 'typer'}>
          <TokenTyper onActivity={onActivity} />
        </div>
      </div>
    </div>
  );
}
