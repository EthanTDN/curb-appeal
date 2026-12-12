# Content guide: building profiles

How to write the profile for each building in `src/data/buildings.json`.

## Facts come from BuildSD, never from imagination
- Stats (stories, homes, affordable homes, height, parking, year, architect, developer) must
  come from the BuildSD article or the official project documents it cites.
- If a number isn't known, leave the field out. Don't estimate.
- Real buildings set `placeholder` to false (or leave it out) and link `articleUrl` to the BuildSD story.
- AI agents may draft bios and prompts, but a human checks every real building before it ships.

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
