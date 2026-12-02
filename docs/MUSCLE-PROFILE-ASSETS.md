# Muscle Profile: anatomical model assets

## What ships now

`src/lib/anatomyModel.ts` builds a **procedural development model** in code:
multi-head muscles laid on the surface of a lofted neutral mannequin, in
male and female proportions.
It contains no third-party geometry, so it carries no licence beyond this
repository's own. It is clearly labelled in the app as a simplified
stand-in, not an anatomical illustration and not a replica of the user.

## Replacing it with a production model

A production model (one GLB per variant, e.g. `male-muscular.glb` and
`female-muscular.glb`, self-hosted under `public/`) must have:

- one mesh per muscle and side named `<muscleId>_left` / `<muscleId>_right`,
  using the ids in `src/lib/muscleRegistry.ts`
  (`validateMuscleMeshes` reports missing and unknown names);
- a single morph target per muscle mesh (index 0) that thickens the muscle
  belly while keeping its attachments, authored and checked in Blender
  across the full 0–1 range (the app shows 0.35 at the baseline);
- a neutral skin/skeleton surface separate from the muscles;
- at most about 150,000 triangles and 5 MB compressed per model.

Add `glb` to the Workbox `globPatterns` in `vite.config.ts` so the model is
cached for offline use.

## Candidate sources: not yet approved

| Source | Licence (verify current terms) | Notes |
|---|---|---|
| BodyParts3D | CC BY-SA 2.1 Japan | Separate muscle meshes; one adult male only. Share-alike: an adapted model must be released under the same licence. |
| Z-Anatomy | CC BY-SA 4.0 (built on BodyParts3D) | Blender files with named muscles; same share-alike obligation; no female variant. |
| Commercial marketplaces | Per-seller licence | Check that the licence allows redistribution inside a web app, where the file is downloadable, and modification. Buying a model doesn't by itself permit this. |
| Custom model in Blender | Owned by the commissioner | The most control over naming, morph targets and both variants. |

Before adding any of these, the maintainer needs to decide whether
share-alike terms fit the project (the repository has no licence file yet),
and record the chosen asset's source, licence text and required attribution
here and in the app.
