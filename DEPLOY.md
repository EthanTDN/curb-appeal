# Deploying Curb Appeal

The app is a static site: `npm run build` puts everything in `dist/`. Any static host works.
Cloudflare Pages is recommended: it's free, fast, and builds a preview of every pull request,
so you can try an agent's PR on your phone before merging it.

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

4. Save and deploy. The site goes live at `https://<project-name>.pages.dev`.

After that:
- Every push to `main` deploys to the live site.
- Every pull request gets its own preview URL, posted on the PR by Cloudflare.
- `public/_headers` keeps the service worker and page from being cached for long, so phones
  pick up new versions; built files in `assets/` are cached forever (their names change on
  every build).

### Custom domain (optional)

In the Pages project, **Custom domains → Set up a domain**. A subdomain such as
`swipe.example.com` is easiest.

## Other hosts

The build uses relative paths (`base: './'` in `vite.config.ts`), so `dist/` works at a domain
root or in a subfolder such as `https://example.com/games/curb-appeal/`, offline support
included. Upload the contents of `dist/` to any static host (Netlify, GitHub Pages on a public
repo, an S3 bucket, ...). Serve `sw.js` and `index.html` with `Cache-Control: no-cache` there too.

## After the first deploy

- Put the public URL in `shareText()` in `src/share/share.ts`, so shared match images link back.
- Open the site on a phone and use **Add to Home Screen** to check it installs.
- If sign-in is set up, add the site's domain to Firebase's authorized domains (ACCOUNTS.md, step 3).
