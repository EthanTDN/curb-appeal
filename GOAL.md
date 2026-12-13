# Goal: "Curb Appeal" (working title for "Building Tinder")

## The idea
A dating-app parody for San Diego buildings. You swipe right or left on real local projects.
Each building has a dating profile: photos, its stats (height, floors, homes, neighborhood,
architect, year, status), and a funny first-person bio with dating-app prompts
("My love language: ground-floor retail", "Looking for: someone who appreciates a good setback").

Swipe right and there's a chance it's a match. Matches go into your collection, your
"little black book" of buildings, with rarity tiers, so landmarks and wild proposals are hard to get.
You get a limited number of approvals per day (10), so every right swipe is a real choice and
people come back daily. Denying is free, up to a daily cap on buildings shown (40).

## Who it's for
The BuildSD community: Discord members first, then BuildSD readers. Mobile-first. It should
feel like an app (full screen, swipe gestures, installable to the home screen) but it's a website,
so a link in Discord is all anyone needs.

## What "done" looks like
- Swiping on 50+ buildings BuildSD has covered, each linking back to its BuildSD article.
- Daily approval limit, matches, and a collection page with rarity.
- Public leaderboards: most-liked buildings, neighborhoods and building types, tallied
  anonymously across all players. Fun to share, and it shows BuildSD what readers want to hear about.
- Share cards: "I matched with [building]!" images for Discord and socials.
- Your own dating profile: players make a profile (name, a drawn avatar, prompt answers and what
  they're looking for in a building) that the buildings react to. Buildings that are your type are a
  bit more likely to approve you back, and each answer a building loves makes it a little more likely
  too (a few answers make some buildings wince). Kept on the device, with answers picked from lists, so there's
  nothing to moderate.

## Later / stretch
- Chat with your matches: silly in-character messages. Start with lines pre-written at build
  time. A live AI chatbot needs a paid API key with cost limits (the personal subscriptions
  can't power a public app), so it comes last.
- More buildings from public data (e.g. city permit data), plus readers suggesting buildings.
- Sync your portfolio across devices for players signed in with their BuildSD account.
- Profiles other players can see, with free-text answers, behind BuildSD sign-in and moderation.

## Not in scope (for now)
- Accounts of our own. Players can optionally sign in with their existing BuildSD account
  (buildsd.org's Firebase login, see ACCOUNTS.md); Curb Appeal never creates accounts or
  handles passwords itself.
- Payments, native app store apps.
- Collecting personal data. Analytics are anonymous swipe counts only.

## Taste and constraints
- Playful, affectionate humor about buildings, never mean about real people or businesses.
- Photos: only ones BuildSD has the rights to use (or freely licensed ones), each with a credit line.
- Vite + React + TypeScript, installable PWA. Building data lives in a JSON file in the repo at
  first. Hosting on Cloudflare Pages (free); the API (swipe tallies, leaderboards, saved
  progress; see API.md) is a Cloudflare Pages Function with a D1 database.
- Fast on a mid-range phone; works one-handed.
