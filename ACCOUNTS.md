# BuildSD accounts in Curb Appeal

Players can sign in with the account they already have on buildsd.org (Firebase Auth, email and
password). Signing in is optional: the game works the same without it.

## What it does today

- **Sign in, sign out, reset password.** The sheet opens from the You page, and signed-out
  players also get a link to it on the Portfolio page.
- **No sign-up in Curb Appeal.** New players get a link to create an account on buildsd.org.
  buildsd.org may set up profile data when an account is created, and creating accounts from a
  second site could skip that, so Curb Appeal only signs in to accounts that already exist.
- **Firebase loads only when needed.** The Firebase code is a separate download that starts only
  when a player opens the sign-in sheet, or on launch if that device was signed in last time.
  Players who never sign in never download it.
- **A signed-in player's portfolio is saved to their account** and follows them to any device,
  once the API is set up (DEPLOY.md). The account sheet says whether it is saved. Their swipes
  also count once per account, so the daily limits hold across their devices. Details, including
  what happens when two devices disagree or one resets: "/api/progress" in API.md.
- **Progress made before signing in joins the account.** After that the device follows whichever
  account is signed in; a second account on the same device gets its own game, not the first one's.
- **"Reset progress" while signed in empties the account's save on every device.**
- **Team stats.** Accounts on the API's team list get a "Team stats" row on their You page.
- **The dating profile is saved to the account too, except its name.** The avatar, prompt
  answers and "looking for" choices follow the player to their other devices, and the newer
  edit wins. The name is the one thing a player types, so it stays on the device: Curb Appeal
  stores nothing typed by players. "Reset progress" leaves the profile alone.

Curb Appeal never sees or stores passwords: they go straight from the form to Firebase. It does
not read or write BuildSD's Firestore or any other BuildSD data. Its own database stores a
signed-in player under a keyed hash of their account id, never the id or the email (API.md).

## Setup (BuildSD team, one time)

You need access to BuildSD's Firebase project in the Firebase console.

1. **Register a web app.** Firebase console → Project settings → General → Your apps → Add app →
   Web. Name it "Curb Appeal". No Firebase Hosting needed. A separate app keeps Curb Appeal's
   usage apart from buildsd.org's in the console.
2. **Copy its config** into the four variables in `.env.example`:

   | Variable | From the config |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` (use the same one buildsd.org uses) |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |

   - **Local testing:** copy `.env.example` to `.env.local` (ignored by git) and fill it in.
   - **Cloudflare Pages:** add the same four as environment variables for Production and
     Preview, then redeploy. They're read at build time.
3. **Authorized domains.** Authentication → Settings → Authorized domains: add
   `curb-appeal.buildsd.org` (and the `.pages.dev` address if you want sign-in to work there too).
4. **API key restrictions.** If the project's browser API key is restricted to certain websites
   in Google Cloud Console (APIs & Services → Credentials), add the Curb Appeal domains to it, or
   sign-in requests from Curb Appeal will be refused.
5. **Check it:** open the site, go to the You page → Sign in, and sign in with a test account.
   Then try "Forgot password?" with that email and confirm the reset email arrives.
6. **Turn on saved progress and team stats:** add `FIREBASE_PROJECT_ID` and `TEAM_EMAILS` to the
   Pages project (DEPLOY.md, "Saved progress and team stats"). Until then signing in works but
   the sheet says the portfolio stays on the device.

If any of the four variables is missing, the app hides everything about accounts. The phone
preview and local builds without `.env.local` work that way.

## Notes

- **Error messages** don't say whether an email has an account ("That email and password don't
  match a BuildSD account."), which matches Firebase's email enumeration protection.
- **Password reset emails** come from BuildSD's Firebase project, using whatever template and
  link buildsd.org already has set up.
- **Sessions** stay on the device (IndexedDB, falling back to localStorage) until the player
  signs out. Curb Appeal also stores a small flag, `curb-appeal:signed-in`, so it knows whether to
  load Firebase at launch.

## Code

- `src/auth/auth.ts`: reads the settings, friendly error messages, and the `AuthService`
  interface the UI uses. Tests use a fake `AuthService`, so they never touch Firebase.
- `src/auth/firebase.ts`: the only file that imports Firebase (loaded on demand).
- `src/auth/useAccount.ts`: React hook tracking the signed-in state.
- `src/components/AccountSheet.tsx`: the sign-in sheet.
- `src/api/sync.ts`, `src/api/useProgressSync.ts`: saving progress to the account.
- `worker/verifyIdToken.ts`: how the API checks a sign-in token.
