# Movement guides come from free-exercise-db, matched loosely

Movement guides use free-exercise-db (github.com/yuhonas/free-exercise-db,
public domain: ~870 exercises with instructions and photos), fetched lazily
from jsDelivr and cached by the service worker so guides work offline. Plans
are written by Claude, so names won't match the library exactly:
`findExercise` does a forgiving token match and returns null when nothing is
close, and the UI falls back to a YouTube search (a Google Images search is
always offered, since any match is a best guess).

A library entry that is a more general form of the planned name scores a
bonus ("Dumbbell Bench Press" for "Flat Dumbbell Bench Press"), but not a
one-word entry: "Plank" is not a guide for "Side Plank".
