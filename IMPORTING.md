# Adding real BuildSD buildings

For people (and agents helping them) adding buildings to `src/data/buildings.json`. Read
CONTENT-GUIDE.md first: it covers the voice and the rules.

There are two ways in. For more than a couple of buildings, use the spreadsheet.

## The spreadsheet way

1. Open `buildings-template.csv` in Google Sheets or Excel (File, Import). It has one column
   per fact and one made-up example row. Delete the example row or leave it; it can't be
   imported.
2. Add one row per building. The table further down says where each fact usually is in the
   article. Leave a cell empty when the article doesn't say. Never estimate.
3. Write each bio and at least two prompts (AI can draft them).
4. **A person reads the whole row against the article, then puts something in its `checked`
   column**: initials, "yes", anything. Rows with an empty `checked` cell are left out, so a
   half-finished spreadsheet is fine to import from.
5. Download the sheet as CSV (File, Download, Comma-separated values) and run:

   ```bash
   npm run import-buildings -- path/to/buildings.csv
   ```

   That only reports: what it would add or update, and every problem, by row number. Fix
   problems in the spreadsheet, download it again, and rerun. Nothing goes in until every
   checked row is right.
6. When the report is clean, run it again with `--write`:

   ```bash
   npm run import-buildings -- path/to/buildings.csv --write
   ```

   It writes `buildings.json` and registers the new ids in `building-ids.json`. Then run the
   usual checks (`npm run check-data`, `npm test`) and commit both files.
7. Once enough real buildings are in, take the ten made-up samples out by adding
   `--retire-samples` to that command.

## The BuildSD draft (`content/`)

`content/buildsd-buildings.csv` is a first draft of 136 buildings from BuildSD's project pages,
in the spreadsheet's format, waiting for a person to check them. Nothing in it is in the game yet:
every `checked` cell is empty.

- **Facts** (name, neighborhood, address, land use, stage, floors, height, homes, affordable
  homes, commercial space, year, architect, developer) were copied from the facts list on each
  project page. Stages map like this: proposed, under review and stalled are `proposed`;
  approved is `approved`; under construction and near completion are `under-construction`;
  completed is `complete`. Parking isn't on the pages, so that column is empty.
- **Bios and prompts** were drafted by AI from each page, under the rules in CONTENT-GUIDE.md: no
  facts that aren't on the page, no names of people or companies. They still need a read.
- **Rarity** is a suggestion, explained in the `why this rarity` column: `landmark` for 400 feet
  or more, `rare` for 20+ floors or 400+ homes, `uncommon` for all or mostly affordable buildings,
  12+ floors, civic buildings and conversions, otherwise `common`. That's about 1 in 14 landmarks.
- **`review notes`** says what to look at in a row: 38 have no address on the page, and 29 have
  something to double-check, usually a floor or home count that disagrees with the article, or a
  stage the article contradicts. The bios leave the disputed facts out, so fixing the number is
  enough.
- **First AI pass (T104).** Those flagged rows have since been read against their pages and linked
  sources by AI. Their `review notes` now start `AI pass:` and say what was changed and what a person
  still has to decide. 26 addresses were filled in from linked sources and three SDSU ones by locating the site on a map
  (the notes give the coordinates); 9 rows still have none. The
  AI pass is a lead, not a check: the `checked` column is still empty on every row.
- **Owner's decisions (T105).** Where sources disagreed, the owner's decisions are in, and each changed row's
  `review notes` end with `Owner's decision (Dec 2026):`. Le Parc got its address from its city permit, so 8 rows
  still have no address.

To check a row: open its `article url`, read the row against the page, fix what's wrong, and
put your initials in `checked`. Then import as above.

`content/buildsd-left-out.csv` lists the 38 project pages that didn't make the draft, and why:
parks, transportation and multi-building plans, plus 13 buildings whose page has no floor count.
Add the floors to one of those and it can go in the spreadsheet like any other.

### Columns

| Column | Notes |
|---|---|
| `checked` | Empty (or "no") until a person has checked the row against the article |
| `id` | Usually empty: the id is made from the name. See "Renaming a building" below |
| `name`, `neighborhood`, `address` | Required |
| `land use` | `residential`, `mixed-use`, `commercial`, `civic`, `healthcare` or `park` |
| `status` | `proposed`, `approved`, `under-construction` or `complete` |
| `rarity` | `common`, `uncommon`, `rare` or `landmark`. Empty means common |
| `stories` | Required. A whole number |
| `height ft`, `homes`, `affordable homes`, `commercial sq ft`, `parking spaces`, `year` | Optional. Whole numbers only, with no units: `4,000` is fine, `85 ft` and `about 120` are not |
| `architect`, `developer` | Optional. Leave empty if the article doesn't name them |
| `article url` | Required: the BuildSD story |
| `bio` | Required, 280 characters at most |
| `prompt 1`, `answer 1` … `prompt 3`, `answer 3` | At least two. Each question is one of the ten in CONTENT-GUIDE.md |
| `photo 1`, `photo 1 alt`, `photo 1 credit` … `photo 3` … | Optional. See "Add a photo" below |

Headings can be capitalised any way, and extra columns (notes, who wrote the bio) are ignored.

### Running it again

The import is safe to rerun with the same or a longer spreadsheet. A row whose building is
already in the game updates it; rows that match the game change nothing; buildings the
spreadsheet doesn't mention are left alone.

### Renaming a building

Ids are permanent, because players' matches are saved by id. The id comes from the name the
first time a building is imported. If the building is renamed later, put its original id in
the row's `id` column, and the import renames it in place. The import refuses a row that
looks like an existing building under a new name (same address and article) until you do.

## By hand

For one or two buildings, edit `src/data/buildings.json` directly.

### 1. Pick a building BuildSD has written about

Start from a published BuildSD article. That article is the source for every fact you enter,
and its URL becomes `articleUrl`.

### 2. Pull the facts from the article

Fill in only what the article (or the documents it links to) actually says. Leave a field out
rather than guessing.

| Field | Where it usually is in the article | Notes |
|---|---|---|
| `name` | Headline or first paragraph | The project's public name; use the address if it has none |
| `neighborhood` | First paragraph | Use the community planning area name BuildSD uses |
| `address` | First paragraph | Street address |
| `landUse` | Project description | `residential`, `mixed-use` (homes over shops), `commercial`, `civic`, `healthcare` (clinics and hospitals), or `park` |
| `status` | Headline or latest update | `proposed`, `approved`, `under-construction`, or `complete` |
| `stats.stories` | Project details | Required |
| `stats.heightFt` | Project details | Optional |
| `stats.homes` / `stats.affordableHomes` | Project details | Affordable can't exceed total |
| `stats.commercialSqft` | Project details | Ground-floor retail, office, etc. |
| `stats.parkingSpaces` | Project details | `0` is a real (and popular) answer |
| `stats.year` | Timeline | Year completed, or expected opening |
| `architect`, `developer` | Credits | Both optional: leave out if the article doesn't name them |

### 3. Choose a rarity

See "Rarity" in CONTENT-GUIDE.md. Most projects are `common`. Keep `landmark` to about
1 in 10 buildings.

### 4. Write the profile

- `id`: lowercase words joined with dashes, e.g. `the-example-on-fifth`. Base it on the
  building's name, not the article's web address. **Ids are permanent.** Players' matches are
  saved by id, so never rename one, even to fix a typo, and never reuse one.
- `bio`: first person, 280 characters max, affectionate and nerdy.
- `prompts`: 2 or 3 from the list in CONTENT-GUIDE.md.

AI can draft the bio and prompts. A person reads them before they ship.

### 5. Add a photo (optional)

Only photos BuildSD owns, has permission to use, or that are freely licensed. Put the file in
`public/photos/` (JPEG or WebP, about 1200 px wide, under 300 KB) and add:

```json
"photos": [
  { "src": "photos/the-example-on-fifth.jpg", "alt": "Seven-story building with a glass corner and shops on the ground floor", "credit": "Photo by Jane Doe for BuildSD" }
]
```

No photo? Use `"photos": []` and the app draws an illustration from the stats.

In the spreadsheet, `photo 1` is the file (`photos/the-example-on-fifth.jpg`, or a full
`https://` address if the photos are hosted elsewhere), `photo 1 alt` describes the picture and
`photo 1 credit` says who took it. The import checks that a file in `public/photos/` is
really there.

### 6. Check and preview

```bash
npm run check-data -- --register
npm test
npm run dev
```

`--register` adds the new building's id to `src/data/building-ids.json`, the list of every id
that has ever shipped. Commit that file with the building. Plain `npm run check-data` (what the
pull request checks run) fails if an id is new and unregistered, missing, or reused.

`check-data` names any problem and the building it's in. In the dev server, swipe until the
building shows up, or use "Reset progress" on the You page to reshuffle.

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
