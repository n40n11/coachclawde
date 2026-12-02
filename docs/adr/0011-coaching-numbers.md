# Coaching numbers live in one auditable module

Every coaching number (minimum weeks per event, ambition thresholds, zones,
tapers, deload cadence, fat-loss rate) lives in `lib/coachingConfig`, which is
data-only and dependency-free so a coach can audit it in one place. They are
starter values that a qualified coach hasn't reviewed yet (see the issue
tracker).

Running zones use the Daniels–Gilbert equations: VO₂(v) = −4.60 + 0.182258·v
+ 0.000104·v² (v in m/min); %max(t) = 0.8 + 0.1894393·e^(−0.012778·t) +
0.2989558·e^(−0.1932605·t) (t in min); VDOT = VO₂(race speed) / %max(race
time). Each zone is the pace whose VO₂ is a fraction of VDOT; easy is a
range. Riegel (T₂ = T₁·(D₂/D₁)^1.06) is a cross-check.
