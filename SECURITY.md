# Security pass

KTP Hub holds the chapter's roster, points and announcements, so I ran a security pass before the
v2 fair on Dec 1, 2026. This is what I checked, what I found, and what I fixed.

**How the app is built:** Clerk handles sign-in. Only the app's server talks to the database
(Supabase), with a secret key; the browser never does. Anyone can sign up, but people who aren't on
the chapter roster are guests and only see made-up sample data.

## What I checked

| Check | Result |
|---|---|
| Every route and action that reads or changes someone's data checks who's signed in | **Yes.** `web/proxy.ts` requires sign-in everywhere except the landing page, sign-in, sign-up, check-in links and the reminders job. All 27 server actions and both API routes look up the signed-in person themselves, and board-only actions refuse everyone else. A check-in link opened while signed out shows nothing; it only points you to the app. The reminders job needs a secret, compared in constant time. |
| Each Supabase table has a grant and row-level security | **Yes.** Row-level security is on for all 22 tables, with no policies, so the public key can't read or write anything. The public roles (`anon`, `authenticated`) have no grants on tables, sequences or functions, and new ones start closed. Only the server's role (`service_role`) has access. |
| Keys stay out of the repo, and agents stay out of `.env` | **Yes.** Keys live in Vercel's environment variables. `.env*` is in `.gitignore`, and a search of the whole git history found no keys. `.claude/settings.json` has a deny rule that keeps agents from reading `.env` files. |
| A rate limit and token cap for model calls | **Doesn't apply:** the app doesn't call a model. |
| Dependencies | `npm audit` finds 0 vulnerabilities. |
| Free tiers | Vercel, Supabase and Clerk are all on free plans, which stop at their limits instead of billing. |

## What I found, and what I fixed

I asked Claude Code to review the whole project for security problems, most serious first, then
fixed each one and checked the fix.

| Severity | What I found | What I fixed | How I checked |
|---|---|---|---|
| High | Guests' phones got the chapter's real announcement and event-reminder notifications. | Chapter notifications only go to brothers on the roster. Guests' posts only notify guests, never brothers. | As a guest, posted with notifications on; only my own device got it. |
| Medium | Guests could join real committees (and get their notifications) and see real committee names. | Guests see sample committees and can't join real ones. | As a guest, checked the committee list and joined and left. |
| Medium | Photos and files had no size limit, and uploads that never made it onto a post were never deleted, which could fill the free storage. | Guests get 25 MB in all; anyone gets 100 MB not yet posted. An hourly cleanup deletes unposted uploads after a day and guests' posts after a week. | As a guest, two 9 MB files went up, a third was refused, and it worked again after deleting a post. Dry runs of the cleanup. |
| Medium | A guest's unverified email was trusted for some checks. | Only a verified email counts. | Code review. |
| Medium | Signing out left the phone subscribed to notifications. | Signing out turns notifications off on that device first. | Signed out as a guest in the browser. |
| Low | Check-in codes could be guessed without limit, and check-in links showed guests real event names. | 5 wrong codes per 5 minutes. Guests can only open the sample check-in. | Typed wrong codes until the limit message; opened a real and a sample link as a guest. |
| Low | Committee leads could run a check-in for any event, worth up to 30 points. | Leads can only run check-ins for their own committees' meetings, up to the committee cap of 20. | Code review. |
| Low | Two check-ins could be started for the same event at the same moment. | A unique index: one check-in per event. | The migration's own check. |
| Low | Row-level security was the only thing keeping the public key out, and the function that makes check-in codes could be called with it. | Took every grant away from the public roles, closed new functions by default, and pinned that function's search path. | The migration's checks, and a test on a local Postgres. |
| Low | Smaller hardening. | Tapping a notification only opens pages in the app. The push key can only load on the server. Calendar files escape every kind of line break. A Permissions-Policy header allows only the camera, only for the app (for QR check-in). | The header checked on the live site. |
| Info | Commits showed my university email in this public repo. | Commits now use GitHub's private address. | `git log`. |

The fixes are in commits `fc0786c`, `a9320c5` and `0878920`.

**Also checked and fine:** board-only pages and actions refuse everyone else; chapter-only links are
shown to brothers only; links people add must be `https`; the server-only secret key is never sent to
the browser.

## Still open

- **Content-Security-Policy header:** after the fair. Clerk's sign-in and bot check load scripts from
  several places, so I'll try it in report-only mode first.
- **Clerk's development instance:** sign-in still runs on it, which allows 100 accounts and has lower
  rate limits. I'll move to a production instance, on a domain the chapter owns, before 100 accounts.
- **Wrong-code limit:** it checks before it records, so many requests sent at the same instant could
  get a few extra tries. That's low risk, since a code only works around its own event.
