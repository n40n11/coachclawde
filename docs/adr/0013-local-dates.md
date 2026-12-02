# Dates are local calendar dates, never UTC

Plan `weekStartDate`s and session dates are local `YYYY-MM-DD` strings, and
weeks start on Monday. `Date.toISOString()` converts to UTC and can shift a
date by a day outside UTC, so dates are formatted with `toLocalISODate` and all
date maths goes through `weekUtils` / `dateUtils`. Timestamps such as
`completedAt` are UTC and converted to local time before their day is taken.
