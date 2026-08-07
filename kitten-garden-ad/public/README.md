# public/ assets

## music.mp3 (required)

The soundtrack. A **30-second silent placeholder** is committed so the project
builds and renders out of the box. Replace it with the real track — same
filename, `public/music.mp3` — and it is picked up automatically.

Brief for the real track:

- **Style:** minimal electro, premium/editorial (Apple / Linear / Vercel launch feel).
- **Length:** ~30s (composition is 900 frames @ 30fps = 30.0s).
- **Drop at frame 240** (00:08.0) — lands on the S2→S3 reveal, right as the
  cream flash hits and the Kitten Garden logo builds.
- The composition already fades the volume in over the first second and out
  over the last second (`<Audio volume={…}>` in `src/KittenGardenAd.tsx`), so deliver
  it at a consistent level; no baked-in fades needed.

## Optional SFX

Referenced as commented slots in `src/KittenGardenAd.tsx`. Drop the files here and
uncomment the corresponding `<Audio>` lines to enable:

- `sfx-whoosh.mp3` — whoosh at frame 240 (reveal).
- `sfx-tick.mp3` — soft ticks as the graph nodes pop in (S4, frames 420–630).
- `sfx-ding.mp3` — ding as the counters land (S5, ~frame 690).

No voice-over.
