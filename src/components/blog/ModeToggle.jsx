export default function ModeToggle({ mode, onToggle }) {
  return <div className="iw-modes" role="radiogroup" aria-label="Reading mode">
    {['eli5','dev'].map(key => (
      <button type="button" key={key} role="radio" tabIndex={mode===key?0:-1}
        aria-checked={mode===key} aria-label={key==='eli5'?'Plain language mode':'Developer mode'}
        onClick={()=>onToggle(key)}
        onKeyDown={event=>{
          if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          const target = event.currentTarget;
          (target.nextElementSibling || target.previousElementSibling).focus();
          onToggle(key==='eli5'?'dev':'eli5');
        }}>{key==='eli5'?'Plain language':'Developer'}</button>
    ))}
  </div>;
}
