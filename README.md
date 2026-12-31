<h1 align="center">
<a href="https://abrarakhunji.com"><picture><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/hero-still.webp"><img src=".github/readme/hero.webp" width="100%" alt="abrarakhunji.com, moving through selected projects under a night sky"></picture></a>
</h1>

<p align="center">
The portfolio of Abrar Akhunji, an AI and full-stack engineer in Ahmedabad.
</p>

<p align="center">
<a href="https://abrarakhunji.com"><b>Visit the site</b></a> ·
<a href="https://abrarakhunji.com/work/"><b>Work</b></a> ·
<a href="https://abrarakhunji.com/blog/"><b>Writing</b></a> ·
<a href="https://abrarakhunji.com/setup/"><b>3D studio</b></a> ·
<a href="https://abrarakhunji.com/contact/"><b>Contact</b></a>
</p>

## Look around

- **[Home](https://abrarakhunji.com):** a sky that changes with the time and weather, and 12 projects with full case studies.
- **[About](https://abrarakhunji.com/about/):** a zero-gravity scene, then the story in chapters.
- **[Hire](https://abrarakhunji.com/hire/):** follow a paper plane through services, process and questions.
- **[Contact](https://abrarakhunji.com/contact/):** write a letter, sign it, and watch it fold into a plane and leave.
- **[Studio](https://abrarakhunji.com/setup/):** a 3D desk with a working computer on it, built around the Golden Gate Bridge.
- **[Inference Weather](https://abrarakhunji.com/blog/):** a blog with 98 posts on AI systems. Many can be read as a simple explanation or in full technical depth.

Open **Boardwalk** on the studio computer for four full-screen games:

| Game | What you do |
|---|---|
| **Skyward** | Run through five worlds and find the 12 projects hidden in them |
| **Fogline** | Jump from a plane, find a gun and outlast 15 rivals. Every round is paint |
| **Desk Circuit** | Race toy cars around the studio desk, day, evening and night |
| **Neural Defense** | Stop the noise with the layers of a neural network |

The site works with a keyboard, on phones, and with reduced motion.

## Run it

You need Node.js 20 or newer. Nothing else has to be set up.

```bash
git clone https://github.com/abrar225/Abrar-Akhunji.git
cd Abrar-Akhunji
npm install
npm run dev
```

Open <http://localhost:5173>.

## Useful commands

| Command | What it does |
|---|---|
| `npm run build` | Builds the site, its search pages and the archived versions |
| `npm run preview` | Serves the finished build |
| `npm run lint` | Checks the code |
| `npm test` | Runs the unit tests, which also play all four games |
| `npm run validate:content` | Checks every blog post |
| `npm run test:e2e` | Builds the site and tests it in a browser |
| `npm run test:studio` | Tests the studio, its apps and the games |

## How it's built

React 19 and Vite 6 make the site. Three.js, GSAP and WebGL handle the 3D and motion, and they only load on the pages that use them. Fogline and Desk Circuit are written in Blood (`blood-games/`), compiled to WebAssembly and drawn with WebGL2.

Every page is also written as plain HTML during the build, so search engines and people without JavaScript can read it. The result is static files, plus small PHP scripts for the newsletter and the contact letter.

| Path | What it holds |
|---|---|
| [`src/pages/`](src/pages/) | One file per page |
| [`src/patchbay/`](src/patchbay/) | The current design |
| [`src/components/desk-os/`](src/components/desk-os/) | The studio and its computer |
| [`src/games/`](src/games/) | The four games |
| [`src/data/`](src/data/) | Projects, experience and services |
| [`src/content/blogs/`](src/content/blogs/) | Blog posts in Markdown |
| [`scripts/`](scripts/) | Build, search and deploy scripts |

Read more in [Architecture](docs/ARCHITECTURE.md), [Development](docs/DEVELOPMENT.md) and [Deployment](DEPLOY.md). Four earlier designs are kept in the [version archive](versions/README.md).
