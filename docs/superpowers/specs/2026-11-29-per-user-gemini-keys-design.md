# Design: Admin-assigned Gemini key per user

**Date:** 2026-11-29
**Status:** Approved and built

## Why

Each reader uses their own Gemini key. The owner wants to set that key for each user
from the admin panel, so readers do not have to find and paste a key themselves.
A reader can still replace it with their own key in Settings.

Today the admin panel's "Gemini key" field only saves to the admin's own browser and
never reaches readers. Read-aloud (`/api/tts`) also lost its key when the shared
Cloudflare secret was deleted.

## Blocking finding: the admin password is public

The admin password is a constant in `src/services/authService.ts` and
`functions/api/admin/users.ts`. The GitHub repo is public and the constant is also in
the deployed JavaScript bundle. Anyone can open the admin panel or call
`/api/admin/users` to list, create and delete users and reset passwords.

Storing users' Gemini keys behind this would expose every key. So the admin login has
to move server-side first, with a new password the owner sets as a Cloudflare secret.

There is also no server session: the browser keeps the user object in localStorage, so
the server cannot tell who is asking. The coach and read-aloud need that to look up
a user's key.

## Goals

- Admin sets, replaces or removes a Gemini key for each user.
- The coach and read-aloud use, in order: the reader's own key from Settings, then
  the key the admin set for them. With neither, the reader is asked to add a key.
- No Gemini key or admin password is ever sent to a browser that should not have it.

## Non-goals

- Salted password hashing (passwords stay unsalted SHA-256 for now; noted as a
  follow-up).
- Changing the user list, roles or login screens beyond what sessions need.

## Design

**Admin login**
- New Cloudflare secret `ADMIN_PASSWORD`, set by the owner with a new password.
- `POST /api/admin/login` checks it server-side and returns an admin session token.
- `/api/admin/users` requires that token (`Authorization: Bearer …`) instead of the
  hard-coded password header. The constant is deleted from all code.

**User sessions**
- `POST /api/auth/login` also returns a session token. Sessions live in `USERS_KV` as
  `session:<random token>` with an expiry (30 days for users, 12 hours for admin).
- The browser keeps the token next to the current user and sends it to `/api/coach`
  and `/api/tts`. Logout deletes the session.
- Readers who are signed in from before this change have no token and are asked to
  sign in once more.

**Per-user keys**
- Stored in `USERS_KV` as `gemini_key:<username>`, separate from the user list, so
  listing users never returns a key.
- The admin panel shows, per user, whether a key is set and its last 4 characters,
  with set, replace and remove actions. The old browser-only "global key" field is
  removed.
- `/api/coach` and `/api/tts` pick the key: reader's own key, else the key stored for
  the session's user, else "no key". No shared server key.

**Local development**
- `wrangler pages dev` with a local `.dev.vars` (ignored by git) holding a test
  `ADMIN_PASSWORD`, and local KV. The localStorage login fallback stays for `vite dev`
  without the server; it simply has no admin-set key.

## Needs the owner

1. Choose a new admin password and set it on Cloudflare before this is deployed
   (production and preview). The old one must be treated as known to everyone.
2. After deploy, sign in to the admin panel and set each user's key.
