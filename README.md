# Works Out

One word. Five clues. All day to work it out. Play at https://bryce-mo.github.io/Works-Out/

A clue lands at 7 am, 10 am, 1 pm, 4 pm and 7 pm on the player's own clock. Each clue brings one guess, to use or save. Solving on the first clue is worth 5 points, on the last 1. The puzzle changes at 7 am.

## What's here

- `index.html`, `app.js`, `app.css`: the game, a plain web page on GitHub Pages
- `sw.js`: shows notifications on phones that can't show them by themselves. It keeps nothing offline on purpose
- `words.txt`: ordinary words, used only to catch typos before they cost a guess. From the SCOWL lists, through the `wordlist-english` package
- `works.woff2`: the Figtree typeface. SIL Open Font License
- `logo.svg`: the logo. The `icon-` files are made from it
- `server/`: the Cloudflare Worker and its one Durable Object, which hold the puzzles, players, scores and notification timer
- `tools/release.mjs`: raises the version, so phones fetch the new files

The puzzles are not in this repo, because it's public. They live on the server and are edited from the Works Out folder in Bryce App.

## Changing it

- The page: edit, run `node tools/release.mjs`, push to `main`. Phones pick it up the next time they load the page.
- The server: edit `server/`, run `node --test` in there, push to `main`. Cloudflare deploys it.

## Rules worth keeping

- The server decides everything: what time it is for a player, which clues are out, whether a guess is right. A clue or answer never leaves it early.
- A player is one row, and looking around writes nothing. That keeps it far inside Cloudflare's free plan.
- A player's day never goes backwards when they fly east, and skipping a day at the date line doesn't break a streak.
- The admin key is given to a phone in exchange for a one-time code. The first code is the `SETUP_CODE` secret in Cloudflare; change that secret to get back in if every connected phone is lost.

## Shared results

The first line is the score out of five: a star for each point, a white circle for the rest. Under it, each guess is a line with one circle per letter. Guess 2 belongs to clue 2, so it's red if it was made then, a hollow red ring if it was saved for later, and green when it's right.

Holding the share button for a second switches to one circle per guess, all on one line, so word lengths stay secret. Holding again switches back. It's a hidden feature on purpose: the only sign is the button's label, and the choice is remembered on that phone.

## Notifications

Messages use the standard declarative shape, so iPhones on 18.4 and later show them without running any of the app's code. A 201 from Apple only means it accepted the message, not that the phone showed it. The server logs every answer (`push`, player, status) in Cloudflare, and keeps the latest one per player for the portal. The app checks its own address each time it opens and repairs it if it has changed.
