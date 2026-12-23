// Ten small places around the bay. Each has one moving part, set going from monitor-os.css.
const scenes = {
  projects: (
    <>
      <path fill="#ffc27d" d="M0 0h56v60H0z" />
      <circle cx="43" cy="15" r="15" fill="#ffe2ad" />
      <path fill="#1c4f7a" d="M0 46h56v14H0z" />
      <path fill="#a62d1f" d="M12 17h5v31h-5zM22 17h4v31h-4z" />
      <path d="m14 22 10 8m0-8-10 8m0 0 10 8m0-8-10 8" stroke="#a62d1f" strokeWidth="1.8" />
      <path fill="#c93f2c" d="M4 11h46l-4 6H4z" />
      <g className="icon-load">
        <path d="M41 17v11" stroke="#102c49" strokeWidth="1.6" />
        <path fill="#f7fbff" d="M33 28h16v11H33z" />
        <path d="M38.5 28v11M43.5 28v11" stroke="#2637c7" strokeWidth="1.8" />
      </g>
      <path fill="#102c49" d="M23 45h31l-5 9H28z" />
    </>
  ),
  safari: (
    <>
      <path fill="#9ed8f6" d="M0 0h56v60H0z" />
      <circle cx="42" cy="17" r="7" fill="#ffd85b" />
      <g className="icon-boat">
        <path fill="#c93f2c" d="M30 14h7v12h-7z" />
        <path fill="#102c49" d="M30 14h7v3.5h-7z" />
        <path fill="#fff" d="M15 25h27v10H15z" />
        <path fill="#2f86bd" d="M18 28h4v4h-4zM25 28h4v4h-4zM32 28h4v4h-4z" />
        <path fill="#fff" d="M7 35h42l-6 14H14z" />
        <path fill="#c93f2c" d="M8.5 38.5h39L46 42H10z" />
      </g>
      <path className="icon-wave" fill="#2f86bd" d="M-14 46q7-5 14 0t14 0 14 0 14 0 14 0 14 0v16h-84z" />
      <path className="icon-wave icon-wave-back" fill="#1c5f93" d="M-14 51q7-5 14 0t14 0 14 0 14 0 14 0 14 0v12h-84z" />
    </>
  ),
  mail: (
    <>
      <path fill="#4b9bd9" d="M0 0h56v60H0z" />
      <path fill="#7dbdea" d="M0 41q10-9 20-3 9-9 20 0 8-4 16 2v20H0z" />
      <g className="icon-gull">
        <path className="icon-wing" fill="#fff" d="M29 27C24 12 13 8 3 13c9 2 14 8 18 17z" />
        <path className="icon-wing icon-wing-far" fill="#dcebf7" d="M27 27C32 12 43 8 53 13c-9 2-14 8-18 17z" />
        <path fill="#fff" d="M18 27q10-7 20 0-2 9-10 10-8-1-10-10z" />
        <path fill="#ff9d3c" d="m26 26 2 5 2-5z" />
        <path fill="#fffaf0" d="M17 37h22v14H17z" />
        <path fill="none" d="m17 37 11 8 11-8" stroke="#c93f2c" strokeWidth="2" />
      </g>
    </>
  ),
  photos: (
    <>
      <path fill="#17304f" d="M0 0h56v60H0z" />
      <circle cx="28" cy="31" r="21" fill="#f7fbff" />
      <circle cx="28" cy="31" r="17" fill="#ff9b62" />
      <path fill="#ffd9a0" d="M11 31a17 17 0 0 0 34 0z" />
      <circle cx="28" cy="31" r="5" fill="#fff3cf" />
      <path fill="none" d="M20 17v28M36 21v22M11 33q9 0 9-14 7 18 16 3 3 9 9 11M11 37h34" stroke="#8f2c22" strokeWidth="2" />
      <g className="icon-blades" fill="none" stroke="#17304f" strokeWidth="2.6">
        {[0, 60, 120, 180, 240, 300].map((turn) => <path key={turn} d="M21 14.5 41 24" transform={`rotate(${turn} 28 31)`} />)}
      </g>
      <circle cx="28" cy="31" r="19" fill="none" stroke="#102033" strokeWidth="4" />
    </>
  ),
  music: (
    <>
      <path fill="#d8432e" d="M0 0h56v60H0z" />
      <path fill="#ff8a5c" d="M0 0h56v18Q28 34 0 18z" />
      <g className="icon-record">
        <circle cx="27" cy="34" r="19" fill="#141b2b" />
        <circle cx="27" cy="34" r="15" fill="none" stroke="#39445c" />
        <circle cx="27" cy="34" r="11" fill="none" stroke="#39445c" />
        <circle cx="27" cy="34" r="7" fill="#ffd85b" />
        <path fill="#c93f2c" d="M27 27a7 7 0 0 1 7 7h-7z" />
        <circle cx="27" cy="34" r="1.6" fill="#141b2b" />
      </g>
      <g className="icon-arm">
        <path fill="none" d="M48 11v14l-9 11" stroke="#fff" strokeWidth="2.8" strokeLinejoin="round" />
        <circle cx="48" cy="11" r="4.5" fill="#fff" />
      </g>
    </>
  ),
  resume: (
    <>
      <path fill="#dbe7f1" d="M0 0h56v60H0z" />
      <path fill="#fff" d="M16 13h29v38H16z" />
      <g className="icon-cover">
        <path fill="#26368f" d="M12 11h30q2 0 2 2v38q0 2-2 2H12z" />
        <circle cx="28" cy="26" r="8" fill="none" stroke="#ffd85b" strokeWidth="1.8" />
        <path fill="none" d="M20 26h16M28 18q-7 8 0 16 7-8 0-16" stroke="#ffd85b" strokeWidth="1.5" />
        <path d="M21 41h14M23.5 45.5h9" stroke="#ffd85b" strokeWidth="2" />
      </g>
      <g className="icon-stamp" fill="none" stroke="#c93f2c">
        <circle cx="42" cy="44" r="9" fill="#f7fbffd9" strokeWidth="2.2" />
        <path d="m37.5 44 3 3.5 6-7" strokeWidth="2.6" />
      </g>
    </>
  ),
  weather: (
    <>
      <path fill="#2b4d7c" d="M0 0h56v60H0z" />
      <g className="icon-beam">
        <path fill="#ffe08a" d="M29 19 64 5v28z" opacity=".9" />
        <path fill="#ffe08a" d="M29 19-8 9v20z" opacity=".45" />
      </g>
      <path fill="#fff" d="m21 52 4-29h8l4 29z" />
      <path fill="#c93f2c" d="m24.1 29-.9 7h11.6l-1-7zM22.3 43l-.8 6h15l-.9-6z" />
      <path fill="#102033" d="M23 21h12v3H23zM25 14h8v7h-8z" />
      <path fill="#fff3c4" d="M26.5 16h5v4h-5z" />
      <path fill="#c93f2c" d="m24 14 5-5 5 5z" />
      <path fill="#eaf2f8" d="M0 49q8-6 17-2 8-5 17 0 9-6 22-1v14H0z" />
      <path className="icon-fog" fill="#bfd3e4" d="M-8 54q9-5 18-1 9-4 18 0 10-5 36 0v9H-8z" />
    </>
  ),
  terminal: (
    <>
      <path fill="#0f1b2d" d="M0 0h56v60H0z" />
      <circle cx="28" cy="31" r="22" fill="#d9a441" />
      <circle cx="28" cy="31" r="17.5" fill="#13263f" />
      {[0, 60, 120, 180, 240, 300].map((turn) => <circle key={turn} cx="28" cy="11.2" r="1.3" fill="#7b5514" transform={`rotate(${turn} 28 31)`} />)}
      <path fill="none" d="m19 24 7 6.5-7 6.5" stroke="#ff8a5c" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path className="icon-cursor" fill="#ffd85b" d="M29 35h10v3.6H29z" />
    </>
  ),
  games: (
    <>
      <path fill="#f59bb6" d="M0 0h56v60H0z" />
      <path fill="#ffd3a6" d="M0 38q28-16 56 0v22H0z" />
      <path fill="none" d="M28 28 17 56M28 28l11 28" stroke="#2637c7" strokeWidth="3.6" />
      <g className="icon-wheel">
        <circle cx="28" cy="28" r="17" fill="none" stroke="#fff" strokeWidth="3" />
        <path d="M28 11v34M11 28h34M16 16l24 24M40 16 16 40" stroke="#fff" strokeWidth="1.5" />
        {['#c93f2c', '#2637c7', '#ffd85b', '#147573', '#c93f2c', '#2637c7', '#ffd85b', '#147573'].map((color, index) => (
          <circle key={index} cx="28" cy="11" r="4.6" fill={color} transform={`rotate(${index * 45} 28 28)`} />
        ))}
      </g>
      <circle cx="28" cy="28" r="3.6" fill="#2637c7" />
      <path fill="#102c49" d="M0 54h56v6H0z" />
    </>
  ),
  settings: (
    <>
      <path fill="#7fb0d8" d="M0 0h56v60H0z" />
      <path fill="#3f74a5" d="M0 42q14-6 28 0t28 0v18H0z" />
      <g className="icon-helm" stroke="#7a3d1b" strokeLinecap="round">
        {[0, 45, 90, 135].map((turn) => <path key={turn} d="M28 8.5v43" strokeWidth="4" transform={`rotate(${turn} 28 30)`} />)}
        <circle cx="28" cy="30" r="13.5" fill="none" strokeWidth="5.5" />
        <circle cx="28" cy="30" r="13.5" fill="none" stroke="#c98545" strokeWidth="1.8" />
        <circle cx="28" cy="30" r="5" fill="#ffd85b" strokeWidth="2" />
      </g>
    </>
  ),
};

export default function OSIcon({ app }) {
  return <span className="gg-icon" data-app={app} aria-hidden="true"><svg viewBox="0 0 56 60">{scenes[app]}</svg></span>;
}
