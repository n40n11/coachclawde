# Muscle Profile: estimates derived on the device, a development model until a licensed one is approved

The Recovery tab (`/you/recovery`) shows a 3D figure whose muscles are
coloured by estimated residual fatigue and sized by strength-derived
development. Everything is derived from the logged sessions already in the
store, so it works offline, follows sync, edits and deletions without extra
code, and nothing new is saved except three preferences.

## Pipeline

Logged sessions → `exerciseMuscleMap` (name → muscles, contribution 0–1,
versioned) → `recoveryEngine` and `muscleDevelopment` → `muscleState` (one
`MuscleState` per canonical muscle in `muscleRegistry`) → colours
(`muscleColours`) and morph influences → `muscleScene` (Three.js meshes) →
`components/muscles/MuscleViewer` (renderer, camera, picking). The renderer
never sees sessions, only colour and morph per muscle. Every coefficient is
in `coachingConfig` (ADR 0011), tagged `MUSCLE_ALGORITHM_VERSION`.

## Recovery

Per completed working set: contribution × effort × clamp(√(reps/8), 0.5,
1.5); timed holds count as 1. Effort comes from the session RPE
(RIR = 10 − RPE), because the app records RPE per session, not per set;
without one it is neutral (1.0) and confidence drops. Each stimulus decays
with the muscle's half-life ÷ the recovery-speed multiplier, residuals over
21 days are summed before bounding (fatigue = 1 − e^(−total/6)), and the time
to fatigue ≤ 0.15 has a closed form (half-life × log2(total / target)),
since one muscle's stimuli share a half-life. Only `complete` sessions count.
A muscle never trained shows grey ("no data"); one trained before the
21-day window counts as recovered.

## Development

Epley e1RM from completed sets of 1–10 reps; bodyweight exercises add a
fraction of the profile's body weight; exercises marked `strength: false`
(holds, carries, band and core work) and sets without a load are left out.
Current = median of the last five sessions within 42 days of the latest
one; baseline = median of the first three (provisional below three).

**Deviation:** the spec smooths the morph once per "qualifying update" and
suggests persisting it. Instead, the smoothing is replayed over every
qualifying session in order, from 0.35 at the baseline. The result is
deterministic, needs no stored state or cache invalidation, follows a
deleted or edited session at once, and never changes without new data
(time passing only flips the *stale* flag after 42 days, and the size is
kept). The current-strength window is anchored to the latest session rather
than to now for the same reason.

## Preferences

Body model, recovery speed and the baseline-reset date are saved in
`profile.program.muscleProfile`, inside the existing `program` jsonb column,
so they sync with no migration. Onboarding carries them over when it
rebuilds `program`. Older installed apps also keep them, except when one
re-runs onboarding, which drops them (they fall back to the defaults). The
body model defaults to the profile's sex until one is picked, and it never
changes any calculation. The colour mode isn't saved: it opens on Recovery.

## Rendering

Plain Three.js, not React Three Fiber: one effect owns the renderer, it
renders only on change (no frame loop, so nothing runs in the background),
and it releases everything on unmount. Three.js is only in the lazy
`MuscleViewer` chunk. Without WebGL, if the context is lost or if the chunk
fails, a message replaces the viewer, and the accessible list (every muscle,
its status and percentage) stays. The canvas lets vertical swipes scroll the
page (`touch-action: pan-y`); horizontal drags turn the figure, and a pinch
zooms it.

## The model is a development asset

No anatomical model that meets the spec is in the repository: a licence
cleared for redistribution in a web app, male and female variants,
separable muscles named by canonical id and authored development morph
targets. `lib/anatomyModel` therefore builds a procedural figure. The body
is a lofted torso (superellipse cross-sections interpolated by height) plus
tapered limb tubes with domed ends, hands, feet and a shaped head. Each
muscle is one or more heads (eight ab blocks, three quad heads, two calf
heads and so on), each a lens-shaped patch laid on the body surface between
its origin and insertion edges, with a fibre bump texture. All heads of a
muscle side are merged into one mesh named `<muscleId>_<left|right>`, with
its own material and one morph target that thickens the belly along the
surface normal while the attachment ends stay fixed (no uniform scaling).
Its outline is a slightly larger patch just under it, so it shows as a
groove line on the body; a second morph target widens it for the selected
muscle. Untracked muscles (neck, rotator cuff, teres major, TFL,
sartorius, peroneals) and tendons and bare bone (linea alba, lumbar fascia,
IT band, knee and Achilles tendons, sternum, clavicles, tibia, elbow) are
drawn in body tones and can't be picked. Proportions follow a standard
7.5-head figure: crotch at about 48% of height, shoulders about two and a
half head widths across. The head has sculpted features, and the feet have
toes.
The UI labels it a simplified development
model. Replacing it with a GLB needs only a loader that produces the same
mesh names (checked by `validateMuscleMeshes`) and a morph target per mesh.
Sources and licence questions are in `docs/MUSCLE-PROFILE-ASSETS.md`.
Rhomboids are deep, so they are listed but not drawn.
