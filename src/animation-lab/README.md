# Animation lab

Open `/animation-lab` on the Vite dev server or a Vercel preview. To test an
offline build locally, set `VITE_ANIMATION_LAB=true`, build and run Vite
preview. Visit the lab once online and wait for the service worker to take
control before going offline.

The 115 factories in `upstream/` come from
[danlex/particles at f840eae](https://github.com/danlex/particles/tree/f840eae6c796553d1bd28e5e04ee41ad10571431).
Alexandru DAN's MIT notice is in `upstream/LICENSE.txt` and in the page.
From the Coach Clawde checkout, run `node scripts/vendor-danlex.mjs <checkout>`
to regenerate the factories from that revision. The importer replaces the
standalone pages' DOM controls and animation loops with the lab adapter.
The factories keep upstream seeds, GPU simulation shaders, point shaders,
camera setup and the per-frame update code.

One renderer and one bloom composer serve every layout and simulation. During
a switch, a GPU pass records each simulation's projected particle positions
by vertex index. The point shaders interpolate toward the corresponding
positions and crossfade their contributions. A lower particle limit draws a
distributed subset of the original 65,536 simulated particles. Render scale,
frame cap and bloom also affect workload.
