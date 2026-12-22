# Portfolio versions

[manifest.json](manifest.json) is the ordered release catalog. Historical entries pin a source commit. The current entry always points to the current site.

| Version | Source | Completion evidence |
| --- | --- | --- |
| v1 Serif Studio | `b6a6217` | End of the April redesign sequence, after the final serif direction and the follow-up résumé and certification updates. |
| v2 Terminal Pulse | `2c3376d` | New homepage and blog experience with project modals and sound. The networked Digital Twin evolved into this release. Its retired assistant is replaced with a contact link. |
| v3 Halide Signal | `8bffe4b` | Final Halide build, including the staged ASCII hero, river simulation and the hiring route added by the October platform rebuild. |
| v4 Build Room | `3230030` | Final workshop design with a guided 3D scene, GitHub contribution city, and standalone Agents at Work showcase. |
| v5 The Patchbay (`signal-field`) | Current | Unified atmospheric shell with live daylight/weather skies, interactive desk and 3D workstation, Three.js work spiral, Flight hire page, multi-agent Crew contact flow, and the Inference Weather station, reader, and newsletter. |

GitHub reported `main` and `codex/zero-to-built` and no tags. Remote `main` at `40c013e` adds only a contribution refresh to the local reviewed baseline. Build and completion evidence establish the design stages. Historical production dates are unavailable.

The November original (`3035d48`), its duplicate root (`ad62941`), and the January motion build (`fed3b25`) are grouped with the April design. The archive keeps the April snapshot as Serif Studio. The intermediate GSAP, WebGL, and April Style Lab states belong to the Serif release. The July Digital Twin drafts and build repair preceded CyberTerminal. The September Halide rollout and mobile polish (`c52c3a5`) precede the final October Halide snapshot. Zero to Built, its review builds and later workshop variations belong to one release family. Signal Studio and Living Blueprint are concept studies. The blue redesign backup and the motion/chapter experiment branches are development snapshots.

## Build and preview

Use Node 22 or newer, npm, Git with full history, and tar. Run:

```sh
npm run build
npx playwright install chromium
npm run test:versions
npm run preview
```

The build recreates each snapshot with its pinned dependencies under `dist/versions/`. `npm run dev` checks those snapshots before starting and reuses a matching build. Both the development server and the production preview serve the same version URLs. Historical pages open without their timed splash screens. Terminal Pulse loads article bodies on demand, and Serif Studio skips its decorative WebGL background on touch and reduced-motion devices. The footer-mounted archive control lets readers move between versions and back to the current site.

## Publishing on Hostinger

`npm run deploy:hostinger` builds and packages the current site and all four archives. The current header lists all versions by default. After publishing, check each archive home, a nested article, and a missing route on Hostinger. Confirm the archived 404 status, content security policy, robots header, and the link back to the current site.

## Add a version

When a distinct design replaces the current one, pin the outgoing design to its final commit, remove its current flag, then append the new entry with the next number. Record completion evidence above. Check historical routes and asset prefixes and add any required adaptation to the build script. Preserve stable version slugs and run the release build and browser checks before rollout.
