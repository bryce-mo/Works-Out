# Works Out

Read `README.md` first. The admin portal for this lives in the `bryce-app` repo, in `works-out/admin.js`.

- No build step for the page. Page changes need `node tools/release.mjs` (patch number only, unless Bryce asks for more).
- Never commit puzzles, answers or keys. This repo is public.
- Server changes need `node --test` in `server/` to pass, and must keep reading existing player rows.
- Keep Cloudflare use low: no polling, no writes for just looking.
