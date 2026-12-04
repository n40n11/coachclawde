# Proven programs are built in the app and picked by a transparent score

The planner offers ten free, published programs (r/Fitness Basic Beginner
Routine, 5/3/1 for Beginners, GZCLP, Fierce 5, PHUL, Lyle McDonald's Generic
Bulking Routine, Reddit PPL, Dumbbell Stopgap, the r/bodyweightfitness
Recommended Routine and the CDC/Tufts Growing Stronger program). Each was
checked against its original or the r/Fitness wiki's copy in December 2026;
the `source` field links it. Exercise names were mapped to common gym names
(rule 10), and two were trimmed: Growing Stronger's finger marching (a
dexterity drill) and its Part III keeps 7 of 12 exercises so a session stays
under an hour.

**Built in the app, not by Claude.** A program is fixed, so the week can be
built instantly and the same way every time. Weights come from the athlete's
logs: the last time the lift was done with the same rep scheme, plus the
program's step if every rep was hit (so GZCLP's 3 × 10 squat isn't given the
5 × 3 weight). With no such log, the start is estimated from the best recent
set (Epley), leaving 2 reps in reserve; 5/3/1 uses a training max of 90% of
that estimate. "Tailor with Claude" exists because the app can't judge
niggles: it sends the built week to Claude as notes on a normal week prompt.

**Recommended by a score, not a model.** `recommendPrograms` adds points for
fit with the onboarding answers: their goals (the first picked, in the form's order, that a program can be tagged for; each program is tagged
strength, muscle or health; losing fat counts as keeping muscle), how active
they are now, the days they usually train (from the profile: the planner
asks for days only after a program is chosen), session length, equipment
(programs needing kit they lack are listed last) and a bonus for programs
that train every muscle group. Programs with all-out sets lose points while a medical
flag is uncleared or the athlete is 65+, and the building itself drops the
all-out sets and caps RPE at 7 in that case. Growing Stronger is only
favoured for adults 60+ or with a medical flag. The weights live in
`PROGRAM_FIT` so a coach can tune them; each one has a plain-words reason
shown in the picker. Ties go to the earlier program in the library.
