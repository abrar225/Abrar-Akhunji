import { useEffect, useState } from 'react';

const minute = 60_000;
const ahmedabadOffset = 330;
const ahmedabad = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' });
const local = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function relativeLabel(offset) {
  const difference = offset - ahmedabadOffset;
  if (!difference) return 'Same time as you';
  const minutes = Math.abs(difference);
  const hours = Math.floor(minutes / 60);
  const duration = [hours && `${hours} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
  return `You’re ${duration} ${difference < 0 ? 'behind' : 'ahead'}`;
}

export default function ContactClocks() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    function update() {
      clearTimeout(timer);
      if (document.hidden) return;
      setNow(new Date());
      timer = setTimeout(update, minute - Date.now() % minute);
    }
    if (!document.hidden) timer = setTimeout(update, minute - Date.now() % minute);
    document.addEventListener('visibilitychange', update);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', update); };
  }, []);
  const offset = -now.getTimezoneOffset();
  return <dl className="post-clocks">
    <div><dt>Ahmedabad</dt><dd><time dateTime={ahmedabad.format(now)}>{ahmedabad.format(now)}</time></dd></div>
    {offset !== ahmedabadOffset && <div><dt>Your time</dt><dd><time dateTime={local.format(now)}>{local.format(now)}</time></dd></div>}
    <div className="post-clock-gap"><dt className="sr-only">Difference</dt><dd>{relativeLabel(offset)}</dd></div>
  </dl>;
}
