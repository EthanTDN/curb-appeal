# Content guide: building profiles

How to write the profile for each building in `src/data/buildings.json`.

## Facts come from BuildSD, never from imagination
- Stats (stories, homes, affordable homes, height, parking, year, architect, developer) must
  come from the BuildSD article or the official project documents it cites.
- If a number isn't known, leave the field out. Don't estimate.
- Real buildings set `placeholder` to false (or leave it out) and link `articleUrl` to the BuildSD story.
- AI agents may draft bios and prompts, but a human checks every real building before it ships.
  The spreadsheet import enforces this: a row only goes in once a person has filled in its
  `checked` column (IMPORTING.md).

## Voice
- The building talks about itself, in first person, like a dating profile.
- Affectionate and nerdy about urbanism: zoning, transit, setbacks, parking minimums, design review.
- Self-aware rather than boastful. The joke is always on the building, never on a person.

## Hard rules
- Never mock real people, neighbors, officials, businesses or tenants by name.
- Nothing sexual beyond dating-app innuendo you'd show your grandma.
- No claims that could read as fact if they're jokes ("I'm up to seismic code" works only as
  the obvious lie in "Two truths and a lie").
- Bio: 280 characters max (the validator enforces it). Prompt answers: one or two short sentences.

## Prompts
Each building gets 2 or 3. Pick questions that fit its personality:

1. My love language
2. Looking for
3. Green flags
4. Dealbreaker
5. Two truths and a lie
6. My most irrational fear
7. We'll get along if
8. Typical Sunday
9. The way to my heart is
10. I'm weirdly proud of

## Rarity
- **Common**: typical projects (5-over-1s, small infill).
- **Uncommon**: notable for a reason (100% affordable, transit-oriented, unusual design).
- **Rare**: towers, big master plans, projects everyone argues about.
- **Landmark**: historic or iconic buildings. Keep these to about 1 in 10.

## Photos
- Only photos BuildSD owns, has permission to use, or that are freely licensed
  (e.g. Wikimedia Commons with a compatible license).
- Every photo needs `alt` text describing it and a `credit` line naming the photographer or
  source and license.
- No photo? Leave `photos` empty and the app draws an illustration from the stats.

## Player profile prompts and reaction lines

Players build their own dating profile from the prompts and answers in
`src/data/profilePrompts.ts`. When they match, the building may say one line about that profile,
from `src/data/reactions.ts`.

- **Answers** are picked from lists, never typed, so nothing needs moderating. Keep each answer
  short enough to read on one or two lines of a phone, and give it a `topic` that finishes
  "<building> liked your answer about ___".
- **Reaction lines** start with `{building}` and are about the building's feelings ("blushed at",
  "has a soft spot for"). Keep them under about 90 characters.
- **No made-up facts.** A reaction line must not claim anything about a building ("has a taco shop
  downstairs"). The only lines that mention a trait (under construction, lots of homes, affordable
  homes, little parking, its height or type) are used only when the building's data really has it.
- Same humor rules as building bios: affectionate, nothing about real people or businesses.

## Chat lines

After a match the building can chat, from the lines in `src/data/chatLines.ts`. It writes first,
the player taps one of three replies, and it answers and asks the next thing: an opener, a
getting-to-know-you round, a closer, then a sign-off. Each building gets its own pick of rounds,
which stays the same every time.

- **Questions and answers** are at most 120 characters; **replies** at most 40, so three fit on a
  phone without scrolling. The tests check both.
- **No made-up facts, again.** A round that mentions a trait (its stage, lots of homes, affordable
  homes, its height) has a `need`, so it's only used for buildings whose data has that trait.
  `{neighborhood}` is filled in from the data. Never write a line that claims a feature ("my rooftop
  pool").
- **Replies are the player's voice:** friendly, a little flirty, never mean. One of the three can be
  shy or awkward; none should insult the building or its neighbours.
- Add a round by adding a version to `OPENERS`, `GETTING_TO_KNOW` or `CLOSERS`. Changing or
  reordering existing versions changes the chats players already had, so add new ones at the end.
