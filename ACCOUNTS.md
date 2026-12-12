# BuildSD accounts in Curb Appeal

Players can sign in with the account they already have on buildsd.org (Firebase Auth, email and
password). Signing in is optional: the game works the same without it.

## What it does today

- **Sign in, sign out, reset password.** The sheet opens from the Portfolio page.
- **No sign-up in Curb Appeal.** New players get a link to create an account on buildsd.org.
  buildsd.org may set up profile data when an account is created, and creating accounts from a
  second site could skip that, so Curb Appeal only signs in to accounts that already exist.
- **Firebase loads only when needed.** The Firebase code is a separate download that starts only
  when a player opens the sign-in sheet, or on launch if that device was signed in last time.
  Players who never sign in never download it.
- **Nothing is saved to the account yet.** The sheet says progress will sync "soon". Syncing
  needs the API Worker; see "Signed-in players" in API.md.

Curb Appeal never sees or stores passwords: they go straight from the form to Firebase. It does
not read or write BuildSD's Firestore or any other BuildSD data.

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
3. **Authorized domains.** Authentication → Settings → Authorized domains: add the Curb Appeal
   domain (for example `curb-appeal.pages.dev`, plus a custom domain if you use one).
4. **API key restrictions.** If the project's browser API key is restricted to certain websites
   in Google Cloud Console (APIs & Services → Credentials), add the Curb Appeal domains to it, or
   sign-in requests from Curb Appeal will be refused.
5. **Check it:** open the site, go to Portfolio → Sign in, and sign in with a test account.
   Then try "Forgot password?" with that email and confirm the reset email arrives.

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
