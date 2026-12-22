import { cloudPath, skyClouds } from './skyContent';

function Birds() {
  return <div className="sky-birds" aria-hidden="true">
    {[0, 1].map(flock => <svg key={flock} className="sky-flock" viewBox="0 0 132 61" fill="none">
      {[[6, 16, .78], [37, 7, 1.12], [67, 27, .88], [97, 37, .62]].map(([x, y, scale], index) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
          <path className="sky-bird" style={{ '--bird-delay': `${index * -.36}s` }}
            d="M1 2C5.5 1.5 9 4.3 12 8.5C14.6 4 19.5 1.9 24 2.2" />
        </g>
      ))}
    </svg>)}
  </div>;
}

export default function SkyBackdrop({ canvas, weatherOnly = false }) {
  return <div className="sky-backdrop" aria-hidden="true">
    {!weatherOnly && <>
      <div className="sky-rain-color" /><div className="sky-night-color" />
      <div className="sky-haze" /><div className="sky-sun" /><div className="sky-moon" />
    </>}
    <div className="sky-stars" />
    {!weatherOnly && <>
      <div className="sky-clouds">
        {skyClouds.map(({ name, width, height }, index) => <img className={`sky-cloud sky-cloud-${index + 1}`}
          key={index} src={cloudPath(name)} alt="" width={width} height={height} decoding="async" />)}
      </div>
      <Birds />
    </>}
    <div className="sky-rain-still" />
    {canvas && <canvas className="sky-atmosphere" ref={canvas} />}
  </div>;
}
