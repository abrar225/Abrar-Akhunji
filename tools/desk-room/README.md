# My Setup studio

The Mac mini on the homepage links to `/setup/`. The first visit loads the wide studio image and screen coordinates. Cinematic mode adds the WebGL room and camera video. Instant mode keeps the still image. The direct route `/setup/?os=1` opens the desktop without loading the room.

## Regenerate the scene

Run these commands at the repository root with Python 3.11, FFmpeg with libx264, and cwebp available. The build uses Blender Cycles through bpy. The preview command produces a smaller image in `tools/desk-room/out/` for checking the composition.

```sh
python3.11 -m venv /tmp/studio-render
/tmp/studio-render/bin/python -m pip install bpy==4.5.3 numpy==1.26.4
/tmp/studio-render/bin/python tools/desk-room/build_room.py preview
/tmp/studio-render/bin/python tools/desk-room/build_room.py final
/tmp/studio-render/bin/python tools/desk-room/build_room.py path
bash tools/desk-room/encode_assets.sh
```

Keep the eight assets in `public/assets/desk-room/` together. The GLB supplies the geometry for pointer parallax. The wide and close Cycles renders supply the two projector textures. The lamp uses a separate wide render with its bounce light and shade emission disabled. Run the `unlit` mode to update just that render. The window uses the generated sky in `tools/desk-room/dusk.png`. The separately authored `golden.webp` wallpaper stays in the public directory when encoding the renders.

Both H.264 clips run at 24 fps for 48 frames. The return clip reverses the original frames. The JSON records each pose and all four projected corners of the monitor. Setup draws each decoded video frame to a canvas and updates the CSS perspective matrix in the same callback to keep the live screen aligned through the camera arc. Changes to the camera path require rendering and encoding the entire set.

The lighting and camera are original work inspired by [Kayzee XP](https://github.com/lefotugrapher/kayzee-xp). Room objects and the Explore panel share their actions in `StudioObjects.jsx`. Object positions use percentages of the square wide render. Check both the full composition and the portrait crop when moving props.

Interface effects are synthesized with Web Audio on the first user gesture. The welcome button uses the browser's speech synthesis with a text caption if no voice is available. The sound setting applies to interface effects and speech. Music playback has its own controls.

## Local checks

Run `npm test` to compare all 48 poses with the projected screen. Run `npm run build:release` and start `npm run preview -- --host 127.0.0.1 --port 4188` in a separate terminal. This builds and serves files locally. Use installed Chrome or Playwright WebKit for the integration checks.

```sh
PORTFOLIO_TEST_URL=http://127.0.0.1:4188 npm run test:studio
PORTFOLIO_TEST_URL=http://127.0.0.1:4188 STUDIO_ENGINE=webkit npm run test:studio
```

The integration suite renders each effect offline and checks its stereo peaks. Speech is stubbed during automation. Review the welcome with a real device voice before publishing.

The music catalogue in `src/components/desk-os/apps/MusicApp.jsx` is a snapshot of the Strick9 channel. Keep full releases and Shorts separate. If an upload becomes available for embedded playback, remove its ID from `onYouTube` after checking the player. Spotify updates through the supplied playlist embed.
