import { useEffect, useState } from 'react';
import { CrewBlock } from './ContactCrew';

const minute = 60_000;
const ahmedabadOffset = 330;
const ahmedabad = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' });
const local = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function offsetLabel(offset) {
  const minutes = Math.abs(offset);
  const hours = Math.floor(minutes / 60);
  const fraction = minutes % 60;
  return `UTC${offset < 0 ? '−' : '+'}${hours}${fraction ? `:${String(fraction).padStart(2, '0')}` : ''}`;
}

function relativeLabel(offset) {
  const difference = offset - ahmedabadOffset;
  if (!difference) return 'Same time zone';
  const minutes = Math.abs(difference);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  const duration = [hours && `${hours} h`, remainder && `${remainder} min`].filter(Boolean).join(' ');
  return `${offsetLabel(offset)} · ${duration} ${difference < 0 ? 'behind' : 'ahead'}`;
}

function ClockCard({ boot, order, title, time, zone }) {
  return <CrewBlock boot={boot} order={order} name={order === 5 ? 'the Ahmedabad clock' : 'the visitor clock'}
    code={`<ClockCard title="${title}" />`} kind="card" className="crew-clock">
    <p className="crew-label">{title}</p>
    <time dateTime={time}>{time}</time>
    <p className="crew-clock-zone">{zone}</p>
  </CrewBlock>;
}

export default function ContactClocks({ boot }) {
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
  return <div className="crew-clocks">
    <ClockCard boot={boot} order={5} title="Ahmedabad" time={ahmedabad.format(now)} zone="IST · UTC+5:30" />
    <ClockCard boot={boot} order={6} title="Your time" time={local.format(now)} zone={relativeLabel(-now.getTimezoneOffset())} />
  </div>;
}
