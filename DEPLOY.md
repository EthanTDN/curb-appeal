# Deploying Curb Appeal

The app is a static site plus a small API (leaderboards, team stats, saved progress; see
API.md). `npm run build` puts the site in `dist/`, and `functions/` holds the API. Cloudflare
Pages runs both for free, and builds a preview of every pull request, so you can try an agent's
PR on your phone before merging it.

**Planned address: `curb-appeal.buildsd.org`.** Use a hyphen, not an underscore: certificate
authorities won't issue an HTTPS certificate for a name with an underscore in it, so
`curb_appeal.buildsd.org` could not be served securely.

Do the steps in this order: site, address, API, sign-in. **Set the address before sharing any
link.** A signed-out player's progress lives in their browser under the site's address, so moving
the site later would empty their portfolio.

## Cloudflare Pages (one-time setup, about 5 minutes)

1. Sign in at dash.cloudflare.com (a free account is fine).
2. Go to **Workers & Pages → Create → Pages → Connect to Git**, authorize GitHub, and pick
   the `curb-appeal` repository. (Cloudflare's menus change from time to time; look for the
   option to create a Pages project from a Git repository.)
3. Build settings:

   | Setting | Value |
   |---|---|
   | Production branch | `main` |
   | Framework preset | None (or Vite) |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Environment variable | `NODE_VERSION` = `22` |

   For BuildSD sign-in, also add the four `VITE_FIREBASE_*` variables from ACCOUNTS.md (for
   Production and Preview). Without them the site works and simply hides sign-in.

   If the game will live anywhere other than `https://curb-appeal.buildsd.org`, also set
   `VITE_SITE_URL` to its full address. The link preview (the title, description and picture
   Discord shows when someone posts the link) needs it; see "Link preview" below.

4. Save and deploy. The site goes live at `https://<project-name>.pages.dev`.

After that:
- Every push to `main` deploys to the live site.
- Every pull request gets its own preview URL, posted on the PR by Cloudflare.
- `public/_headers` keeps the service worker and page from being cached for long, so phones
  pick up new versions; built files in `assets/` are cached forever (their names change on
  every build).
- The build writes its list of files into `sw.js`, so each deploy has a different service
  worker. A phone that opens the game after a deploy downloads the new files for offline use
  and deletes the previous version's.
- `npm run build` fails if the main script grows past 100 kB gzipped (`scripts/check-size.mjs`).
  About two thirds of that is React. Sign-in, every page and sheet other than the deck (team
  stats included) and the code that draws share images are separate files that load the first
  time they're needed; all but sign-in are still saved for offline use on the first visit.

## The address (once)

In the Pages project, **Custom domains → Set up a domain**, and enter `curb-appeal.buildsd.org`.

- If buildsd.org's DNS is in the same Cloudflare account, Cloudflare adds the record for you.
- If it's in another account or at another provider, add this record there after starting the
  step above: `CNAME  curb-appeal  →  <project-name>.pages.dev`.

buildsd.org is already served through Cloudflare, so whoever manages that account can do this.

## The API (once, about 10 minutes)

Without these steps the site still works; it just has no leaderboards and saves nothing online.
Cloudflare renames its menus from time to time, so look for the nearest match if a name below
has moved.

1. **Create the database.** Cloudflare dashboard → **Storage & Databases → D1 → Create**. Name
   it `curb-appeal`. Leave it empty: the tables create themselves.
2. **Connect it to the site.** Pages project → **Settings → Bindings → Add → D1 database**.
   Variable name `DB`, database `curb-appeal`. Do this for **Production** only, so previews of
   pull requests can't write to the real tallies. (A preview then answers "not configured" and
   the app carries on without leaderboards.)
3. **Add the secret.** Pages project → **Settings → Variables and Secrets → Add**, for
   Production, type **Secret**:

   | Name | Value |
   |---|---|
   | `HASH_SECRET` | A long random string. Make one with the command below. |

   ```bash
   openssl rand -base64 32
   ```

   Players are stored only as a hash made with this secret. **Set it once and never change it:**
   a new secret makes every player look new, and signed-in players' saved portfolios could no
   longer be found. Keep a copy somewhere safe, such as a password manager. It must never go in
   the repo.
4. **Redeploy** (Deployments → the latest one → Retry deployment). Bindings and variables only
   take effect on a new deployment.
5. **Check it.** Open `https://curb-appeal.buildsd.org/api/leaderboard`. You should see JSON
   with empty lists. Then swipe five buildings on the site, open
   the Leaderboards tab, and expect "Not enough swipes yet" until buildings reach 20 swipes.

The repo has no `wrangler.toml` on purpose: the dashboard holds the settings. If one is ever
added with `pages_build_output_dir`, it replaces the dashboard's bindings, so they would have to
move into it.

### Saved progress and team stats (after sign-in is set up)

These need BuildSD sign-in working first (ACCOUNTS.md). Then add, under **Variables and Secrets**
for Production, as plain text:

| Name | Value |
|---|---|
| `FIREBASE_PROJECT_ID` | BuildSD's Firebase project id: the same value as `VITE_FIREBASE_PROJECT_ID`. |
| `TEAM_EMAILS` | Emails of the BuildSD accounts that may see team stats, separated by commas. Each must be a verified email in Firebase. |

Redeploy. Signed-in players' portfolios are then saved to their accounts, and the accounts on
the list get a "Team stats" row on their You page. To remove someone, take their email
off the list and redeploy.

### What the free plan covers

100,000 API requests, 5 million database rows read and 100,000 rows written a day. Writes are the
limit that matters: about 1,000 players using all 40 swipes in a day, or a few thousand typical
ones (an estimate). Past a limit the API stops until the next day; the game carries on and
swipes wait on players' devices. The dashboard shows usage under D1 and under the Pages project's
Functions metrics.

### Running it on your own computer

```bash
npm run build
```

```bash
npm run api
```

That serves the site and the API at `http://localhost:8788` with a local database in
`.wrangler/` (ignored by git). With it running, `npm run dev` forwards `/api` to it.

## Other hosts

Any static host can serve the game without the API. Build with the API switched off, so the app
doesn't send swipes nowhere or show a leaderboards button that can't work:

```bash
VITE_API=off npm run build
```

The build uses relative paths (`base: './'` in `vite.config.ts`), so `dist/` works at a domain
root or in a subfolder such as `https://example.com/games/curb-appeal/`, offline support
included. Upload the contents of `dist/` to any static host (Netlify, GitHub Pages on a public
repo, an S3 bucket, ...). Serve `sw.js` and `index.html` with `Cache-Control: no-cache` there too.

## After the first deploy

- Share a match and check the link it posts starts with the site's address. Shared links are
  made from the address the game is opened at, so there is nothing to fill in.
- Open the site on a phone and use **Add to Home Screen** to check it installs.
- If sign-in is set up, add the site's domain to Firebase's authorized domains (ACCOUNTS.md, step 3).
- Sign in on a phone and a laptop with the same BuildSD account and check a match made on one
  shows up on the other. This has only been tested with a stand-in for Firebase (API.md, "How it
  was checked").

## Link preview

When someone posts the game's link in Discord, iMessage or Slack, those apps show a card with
a title, a description and a picture. The page's `og:` tags provide them (added at build time
by `linkPreview` in vite.config.ts), and the picture is `public/og.png`.

- The tags must carry full web addresses, so they use `VITE_SITE_URL`, which defaults to
  `https://curb-appeal.buildsd.org`. A preview deploy on a `pages.dev` address still points
  its picture at the main address, which is fine once the main site is live.
- To change the picture, edit `scripts/make-og.mjs` and run `npm run og`. Commit the new PNG.
- Discord keeps a link's preview for a while. After changing the picture, post the link with
  `?v=2` on the end to see the new one.

### Links to one building

The game's Share buttons post `https://<site>/b/<building id>`. That address is a tiny page of
its own (worker/sharePage.ts, run by `functions/b/[id].ts`): it carries the building's name and
the start of its bio in its `og:` tags, so the card in Discord reads "Jacaranda Flats on Curb
Appeal", and it sends a person's browser straight on to the game with that building's profile
open (`/?b=<id>`). The game's own page is still a plain file; no Function runs for it.

- The picture is the game's `og.png`, unless the building has a photo at a full `https://`
  address, in which case the card shows that photo.
- A link to a building that has since been retired opens the game's front page.
- A build without the API (`VITE_API=off`) has no Functions, so there the Share buttons post
  `/?b=<id>` instead, which previews with the game's general card.
- To try it: `npm run build && npm run api`, then
  `curl -s http://127.0.0.1:8788/b/<a building id> | grep og:` shows the tags, and opening the
  same address in a browser lands on the game with the profile open.

