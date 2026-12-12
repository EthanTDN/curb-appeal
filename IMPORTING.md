# Adding a real BuildSD building

A step-by-step guide for people (and agents helping them) adding a building to
`src/data/buildings.json`. Read CONTENT-GUIDE.md first: it covers the voice and the rules.

## 1. Pick a building BuildSD has written about

Start from a published BuildSD article. That article is the source for every fact you enter,
and its URL becomes `articleUrl`.

## 2. Pull the facts from the article

Fill in only what the article (or the documents it links to) actually says. Leave a field out
rather than guessing.

| Field | Where it usually is in the article | Notes |
|---|---|---|
| `name` | Headline or first paragraph | The project's public name; use the address if it has none |
| `neighborhood` | First paragraph | Use the community planning area name BuildSD uses |
| `address` | First paragraph | Street address |
| `landUse` | Project description | `residential`, `mixed-use` (homes over shops), `commercial`, `civic`, or `park` |
| `status` | Headline or latest update | `proposed`, `approved`, `under-construction`, or `complete` |
| `stats.stories` | Project details | Required |
| `stats.heightFt` | Project details | Optional |
| `stats.homes` / `stats.affordableHomes` | Project details | Affordable can't exceed total |
| `stats.commercialSqft` | Project details | Ground-floor retail, office, etc. |
| `stats.parkingSpaces` | Project details | `0` is a real (and popular) answer |
| `stats.year` | Timeline | Year completed, or expected opening |
| `architect`, `developer` | Credits | Developer is optional |

## 3. Choose a rarity

See "Rarity" in CONTENT-GUIDE.md. Most projects are `common`. Keep `landmark` to about
1 in 10 buildings.

## 4. Write the profile

- `id`: lowercase words joined with dashes, e.g. `the-example-on-fifth`. Base it on the
  building's name, not the article's web address. **Ids are permanent.** Players' matches are
  saved by id, so never rename one, even to fix a typo, and never reuse one.
- `bio`: first person, 280 characters max, affectionate and nerdy.
- `prompts`: 2 or 3 from the list in CONTENT-GUIDE.md.

AI can draft the bio and prompts. A person reads them before they ship.

## 5. Add a photo (optional)

Only photos BuildSD owns, has permission to use, or that are freely licensed. Put the file in
`public/photos/` (JPEG or WebP, about 1200 px wide, under 300 KB) and add:

```json
"photos": [
  { "src": "photos/the-example-on-fifth.jpg", "alt": "Seven-story building with a glass corner and shops on the ground floor", "credit": "Photo by Jane Doe for BuildSD" }
]
```

No photo? Use `"photos": []` and the app draws an illustration from the stats.

## 6. Check and preview

```bash
npm run check-data -- --register
npm test
npm run dev
```

`--register` adds the new building's id to `src/data/building-ids.json`, the list of every id
that has ever shipped. Commit that file with the building. Plain `npm run check-data` (what the
pull request checks run) fails if an id is new and unregistered, missing, or reused.

`check-data` names any problem and the building it's in. In the dev server, swipe until the
building shows up, or use "Reset progress" in the portfolio to reshuffle.

## Removing a building

Delete its entry from `buildings.json`, then change its line in `src/data/building-ids.json`
from `"active"` to `"retired"`. Leave the line there so the id is never used again. The building
disappears from decks and from players' portfolios. The sample buildings get retired this way
once real ones are in.

## Example entry

**This is an example only. "The Example on Fifth" is a made-up building; don't add it to the
data file.**

```json
{
  "id": "the-example-on-fifth",
  "name": "The Example on Fifth",
  "neighborhood": "Hillcrest",
  "address": "1234 Example Ave",
  "landUse": "mixed-use",
  "status": "under-construction",
  "stats": { "stories": 7, "heightFt": 85, "homes": 120, "affordableHomes": 12, "commercialSqft": 4000, "parkingSpaces": 0, "year": 2027 },
  "architect": "Example Architects",
  "developer": "Example Development Co.",
  "photos": [],
  "articleUrl": "https://example.com/buildsd-article",
  "bio": "Zero parking spaces and zero regrets. I'm 120 homes over a corner cafe, two blocks from the bus, and I've been waiting my whole life for someone who walks.",
  "prompts": [
    { "question": "Green flags", "answer": "You own a bike, or at least a nice pair of walking shoes." },
    { "question": "I'm weirdly proud of", "answer": "My corner. Floor-to-ceiling glass, and the cafe gets the morning sun." }
  ],
  "rarity": "common"
}
```

Real buildings leave out `placeholder` (or set it to `false`).
