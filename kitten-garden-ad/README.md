# Kitten Garden — 30s product ad

Remotion (React + TypeScript) launch film for **Kitten Garden**, the persistent
memory graph for Mistral Vibe. 900 frames @ 30fps, exactly 30.0s.

## Render

```bash
# 16:9 — 1920x1080
npx remotion render KittenGardenAd out/kitten-garden-ad.mp4 --codec h264 --crf 17

# 9:16 — 1080x1920 (same scenes, reflowed for portrait)
npx remotion render KittenGardenAdVertical out/kitten-garden-ad-vertical.mp4 --codec h264 --crf 17
```

Open the editor with `npx remotion studio`. Single frames for checking layout:
`npx remotion still KittenGardenAd out/f.png --frame=440 --scale=0.3`.

## Storyboard

| Frames | Scene | Beat |
| --- | --- | --- |
| 0–120 | S1 Hook | "Your AI assistant / forgets everything." disintegrates via `pixelDissolve()` |
| 120–240 | S2 Problem | Conversation wall compresses into an unreadable mass, stamped `LOSSY COMPACTION` |
| 240–420 | S3 Reveal | Cream flash → kitten logo builds pixel by pixel → `KITTEN GARDEN` wordmark |
| 420–630 | S4 Living graph | Nodes pop in, edges draw, three clusters name themselves, one toggles off |
| 630–780 | S5 Live recall | Chat question → pulse → `uv run pytest` lights up → two counters land |
| 780–900 | S6 Closing | Logo lockup, tagline, credits; the orange halo is the last light out |

Scene durations sum to 960 frames; the four 15-frame fades overlap away 60, so
the timeline is exactly 900. `getAdDuration(fps)` in `src/KittenGardenAd.tsx`
computes this from `linearTiming().getDurationInFrames()` — never hardcode it.

## Zooms

Every scene enters on a zoom that settles fast — `src/components/ZoomIn.tsx`
wraps each `<TransitionSeries.Sequence>` with a per-scene starting scale. S4
uses a long six-second settle so the constellation keeps opening out while it
builds; the others snap in around a second.

The zoom is done in-scene rather than with a shader presentation such as
`crossZoom()`: those cannot wrap scenes that already render through
`<HtmlInCanvas>` and deadlock the render on canvas resize.

## Cats

The pixel grids in `src/components/PixelCat.tsx` are copied verbatim from the
shipping product (`frontend/src/components/PixelCat.tsx`) — same three poses
(sitting / sleeping / playing) and the same palette (white, `#121115`,
`#ff9bbd`, `#ffd21e`). The graph nodes and the app logo use the real kittens.

## Editable props

`KittenGardenAd` carries a zod schema, so `accentColor`, `tagline`,
`memoriesRecalled` and `tokensSaved` are editable from the Studio sidebar
without touching code. Key elements are `<Interactive.Div>` with descriptive
names, so they stay editable in Visual Mode.

## Audio

`public/music.mp3` is a **silent 30s placeholder** — see `public/README.md` for
the brief (minimal electro, drop at frame 240) and the commented SFX slots.

## Conventions

Every animation is `useCurrentFrame()` + `interpolate()` with clamped
extrapolation; there are no CSS transitions or animations, which do not render
frame by frame. Easing curves live in `src/theme.ts`: ease-out for entrances,
ease-in for exits, and an overshoot used exactly twice (the logo's last pixel,
and the recalled node's pop).
