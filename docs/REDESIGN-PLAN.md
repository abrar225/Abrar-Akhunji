# Redesign plan

Work lands in stages. Abrar reviews each stage before the next one starts.

## Decisions

| Area | Decision |
|---|---|
| Hero and header | Résumé and contact buttons in the hero. Work, About and Contact in the header. Versions in the menu and footer. |
| Projects | All 11 stay, with equal standing. |
| Homepage writing | Newest post, plus the Fixo Flow and PacketLark posts pinned. |
| Private work | FastAPI and PostgreSQL are listed as used in private work, with no further claim. |
| About | Zero-gravity sky with floating panels, then stacked story chapters. |
| Hire | Flight path: one continuous flight from problem to handover. |
| Contact | A letter that folds into a paper plane when sent. Messages are really delivered. |
| Cursor | A paper dart with mood weather, on the whole site. Quiet on articles and forms. Mouse devices only. |
| Desktop OS | Golden Gate OS, with its own design language. |
| Games | Four: sky platformer, 3D battleground, Desk Circuit racing, Neural Defense. |

References for motion and feel: carterogunsola.com (draggable objects, live data), extrafazant.nl (stacked cards, mixed type), 6g-studio.com (floating figure, zero gravity). Ideas only: no code, assets or layouts are copied. KnackHound's Motion Playbook (MIT) supplies patterns such as `scroll-story` and `kinetic-type`.

## Stage 1: fixes and case studies (built)

Hero and header, contact page scrolling, loading jumps, blog tables, supported skill claims, homepage writing and the new case study layout.

## Stage 2: About, Hire, Contact and the cursor

- **About** (built, in review): the illustrated figure floats in a Three.js sky (`AboutStage.jsx`, `gravityScene.js`). Curved project, certificate and photo panels orbit it, and a zero-gravity switch releases them to grab and throw. Study, Work, Builds and Now then stack on scroll (`AboutChapters.jsx`, `useAboutMotion.js`). No closing "Let's talk" block: the hero and footer carry those links.
- **Hire** (built, in review): one paper plane flies one path down the page as it scrolls, past each service and its projects, the process, the options, places and FAQ, and lands beside "Write to me". `flyRoute.js` flies it, `flightRoute.js` holds the route maths.
- **Contact** (built, in review): airmail letter with topic, message and an optional drawn signature. Sending folds it into a plane (`letterFlight.js`); a failed send unfolds it with the words kept. The old crew animation is gone. `paperPlane.js` folds the sheet for both pages.
- **Delivery** (built, not yet live): `public/api/contact.php` emails letters through the newsletter's Resend setup. See `DEPLOY.md`. The mail link stays as a fallback.
- **Cursor** (built, in review): the pointer is a paper dart that the browser draws as a system cursor, so it has no lag (`cursorDart.js`). A small piece of weather follows it (`cursorWeather.js`) and changes with how the visit is going (`mood.js`): calm, curious, playful, unsure, lost, frustrated or asleep. Set `data-cursor` on an element to give it a word. Readings come from movement, presses and scrolling only, and are never stored or sent. The thresholds were tuned on simulated visitors, so real accuracy is still to be measured: open a page with `?mood-lab` on the dev server to record people, then run `node scripts/score-moods.mjs <folder>`.

## Stage 3: Golden Gate OS

Built, in review. Everything is in `src/components/desk-os/`.

- **Wallpaper**: `gateShader.js` draws the bridge, bay, fog, sun, moon, lamps and traffic from the time in Ahmedabad. `GateWallpaper.jsx` runs it at 30 fps, softens it on slow machines, and falls back to `golden.webp` without WebGL.
- **Dock**: `Dock.jsx` is a small suspension bridge whose road gives under the icons.
- **Icons**: `OSIcon.jsx`, ten drawn scenes in the arch of the bridge towers, each with a moving part.
- **Windows**: `OSWindow.jsx` and `windowMotion.js`. `WindowManager.js` holds the state, snapping zones and overview layout.
- **Names**: Shipyard (projects), Ferry (browser), Gull Post (mail), Viewfinder (photos), Pier Radio (music), Passport (résumé), Fog Notes (articles), Engine Room (terminal), Boardwalk (games), Helm (settings). Plain names still work in search and the terminal.

## Stage 4: games (built)

All four open full screen from Boardwalk, load only when opened, and support keyboard, touch and pause. Characters, levels, art and sound are original. The three old mini games are gone.

1. **Skyward**: Abrar's cut-out character, 5 worlds with a boss each, hidden rooms and 3 power-ups. The 12 collectibles are the real projects and link to their case studies.
2. **Fogline**: a 3D island with 15 rivals. Jump from a transport plane, open a parachute, loot houses for 5 guns, crouch, crawl, lean and aim down the sight as the fog closes. Every round is paint. 3 difficulty levels, easy first.
3. **Desk Circuit**: 3 tracks around the studio desk, with a loop, a jump and an overpass. Drift to charge a boost, race 3 rivals or your own ghost, with 3 difficulty levels and 3 cameras.
4. **Neural Defense**: 6 model layers as towers, 7 kinds of noise and 3 networks.

## Checks for every stage

- Layout shift under 0.1, no horizontal overflow from 320px up, and no page that scrolls itself.
- Everything works with a keyboard and with reduced motion. Text contrast meets WCAG AA.
- `npm run lint`, `npm test`, `npm run test:e2e` and `npm run test:versions` pass.
