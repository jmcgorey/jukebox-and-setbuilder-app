# Jukebox Build Plan

This document describes how we'll build the MVP: the milestones, the screens, the API endpoints, and the testing approach. It builds on:

- [jukebox_product_spec.md](jukebox_product_spec.md): what the app does
- [architecture.md](architecture.md): the technology choices
- [data_model.md](data_model.md): the database design and queue logic
- [csv_format.md](csv_format.md): the library CSV format

## Milestones

Each milestone ends with something working. M0-M3 are built and tested locally (see [Local Development](#local-development)); the app is first deployed at the start of M4, before the first real gig. Manual mode comes before Live Jukebox: it exercises the whole queue engine without the audience side, and gives the performer something usable at real gigs early.

### M0: Project Setup

Set up the project so that every later milestone is just adding features.

- pnpm workspace with `apps/web`, `apps/api` and `packages/shared`
- Vue 3 + Vite + TypeScript app; Fastify API that serves the built app
- Drizzle connected to a Neon development branch, with a first migration
- Vitest, ESLint, Prettier, and TypeScript type checking
- GitHub repository, with GitHub Actions running lint, type checks and tests on every push
- `pnpm dev` (development) and `pnpm build && pnpm start` (production build, run locally) both working

**Done when:** a placeholder page shows data read from the development database, both in `pnpm dev` and in the locally run production build, and CI passes.

### M1: Sign-in and Performer Profile

- better-auth with Google, open sign-up disabled, allowed-email check
- Seed script (creates the performer row) and recovery script
- Dashboard shell with protected routes and sign-out
- Profile screen: display name, bio, tip link, links, auto-close hours
- Audience bio page, and the "No show right now" state
- Privacy policy page (`/privacy`), linked from the bio page (see [the spec](jukebox_product_spec.md#privacy-policy))

**Done when:** the performer can sign in and edit their bio, the audience URL shows the bio with "No show right now", and the privacy page is linked from the bio.

### M2: Song Library

- Add, edit and delete songs (soft delete), with duration entered as minutes and seconds
- Duplicate check with a friendly message
- Library search and filtering (title, artist, album, year, tags)
- CSV import and export

**Done when:** the performer can enter or import their whole library.

### M3: Setlist Builder

- Create, edit and delete Draft setlists (name, mode, date, venue, notes)
- Add songs by searching the library; remove songs
- Drag to reorder (Manual setlists)
- Copy a setlist

**Done when:** the performer can build setlists for upcoming shows.

### M4: Manual Shows (first usable release)

**First, deploy:**

- Render web service connected to the repo, deploying only after CI checks pass
- Neon production database, with migrations run on deploy
- `jukebox.<domain>` CNAME in Squarespace; Render issues the HTTPS certificate
- Production return address added to the Google sign-in credentials, along with the privacy policy address (`https://jukebox.<domain>/privacy`)
- Seed the production performer row, and sign in on the real domain

**Then build:**

- Activate (including completing a setlist that's already Active) and complete
- The queue engine from the data model: Now Playing auto-advance, mark played, skip, add a song, clear queue, undo
- Performer queue screen, usable on a phone
- Live updates for the performer (polling with ETags)
- Auto-close: the dashboard prompt, and the audience page going back to "No show right now"
- Audience "No requests tonight" state
- Setlist History (list and played/skipped order), including copying from history

**Done when:** the performer can run a real Manual-mode gig from the deployed app at `jukebox.<domain>`. **Try it at a real show before starting M5.**

### M5: Live Jukebox

- Audience Song Request view: search and browse, with audience-facing statuses
- Request form, confirmation (position, wait estimate, tip link), and error states
- My Requests
- Audience Queue view, including Already Played
- Pause and resume requests
- Edit while Active (adding and removing available songs)
- Rate limiting
- Live updates for the audience

**Done when:** a full Live Jukebox show works end to end.

### M6: MVP Polish

- Mobile polish for the audience pages (tap targets, slow connections, loading states while a sleeping server wakes up)
- Empty states and error messages throughout
- Basic accessibility check (labels, contrast, keyboard use in the dashboard)
- Scheduled `pg_dump` backup through GitHub Actions
- A rehearsal show with several real phones before the first public Live Jukebox gig

**Done when:** everything in the spec's "In the MVP" list works.

## Screens and Routes

### Audience (`/`)

| Route | Screen |
|---|---|
| `/` | **Request** (when requests are open or paused): song search/browse list. Tapping a song opens the request form as a sheet; a confirmation sheet follows. When there's no live jukebox show, this route shows the "No show right now" / "No requests tonight" message plus the bio instead. |
| `/queue` | **Queue**: Now Playing, upcoming songs (with My Requests highlighted), expandable Already Played |
| `/about` | **Bio**: bio text, links, tip link, and a link to the privacy page |
| `/privacy` | **Privacy policy**: what the app stores and why (see [the spec](jukebox_product_spec.md#privacy-policy)) |

A small header (show name/venue, requests open or paused) and a bottom tab bar (Request, Queue, About) appear when a live jukebox show is running.

### Performer Dashboard (`/dashboard`)

| Route | Screen |
|---|---|
| `/dashboard/sign-in` | Google sign-in button |
| `/dashboard` | **Home**: the Active show (with a link to the queue, or the auto-close prompt), Draft setlists, recent history |
| `/dashboard/show` | **Performer queue** (designed for phones): Now Playing with chart link, notes and requester; upcoming queue; Played and Skipped sections; add song, clear, undo, pause/resume, complete |
| `/dashboard/library` | **Song Library**: search/filter list, add/edit form (side panel), delete, import, export |
| `/dashboard/setlists` | **Setlists**: Draft and Active setlists |
| `/dashboard/setlists/new` and `/dashboard/setlists/:id` | **Setlist Builder**: details, mode, songs, ordering, copy, delete, activate |
| `/dashboard/history` | **History**: Completed setlists, newest first |
| `/dashboard/history/:id` | **History detail**: played/skipped order, "copy to new setlist" |
| `/dashboard/profile` | **Profile**: display name, bio, tip link, links, auto-close hours |

## API Endpoints

### Conventions

- All endpoints are under `/api` and use JSON, except the CSV import and export.
- Request bodies and parameters are validated with Zod schemas from `packages/shared`.
- Errors use one shape: `{ "error": { "code": "already_requested", "message": "…" } }`.
- Status codes: `400` invalid input, `401` not signed in, `404` not found, `409` conflict with the current state (already requested, requests closed, can't undo, etc.), `429` rate limited.
- Every `/api/dashboard/*` endpoint requires a session, and only touches the signed-in performer's data.
- **Show actions name the entry they act on.** For example, "mark played" sends the Now Playing entry's ID, and the server refuses if that entry isn't Now Playing anymore. This protects against double taps: two quick taps on "Played" can't mark two songs played.

### Audience (public)

| Method and path | Purpose |
|---|---|
| `GET /api/public/performer` | Display name, bio, links, tip link |
| `GET /api/public/show` | Show state (none / manual / jukebox), show name and venue, whether requests are open, and every entry with its audience-facing status, `queue_position`, and `requested_at`. Uses ETags. |
| `POST /api/public/requests` | Request a song: `{ entryId, requestedBy?, notes? }`, with the `X-Device-Id` header. Returns `{ entryId, requestedAt, position, waitSeconds? }`. Errors: `already_requested`, `requests_closed`, rate limited. |

### Sign-in

| Method and path | Purpose |
|---|---|
| `/api/auth/*` | Handled by better-auth (Google sign-in, sessions, sign-out) |
| `GET /api/dashboard/me` | The signed-in user and their performer |

### Profile

| Method and path | Purpose |
|---|---|
| `GET /api/dashboard/profile` | Performer profile |
| `PUT /api/dashboard/profile` | Update display name, bio, tip link, links, auto-close hours |

### Song Library

| Method and path | Purpose |
|---|---|
| `GET /api/dashboard/songs` | All songs (not deleted). The dashboard searches and filters them in the browser. |
| `POST /api/dashboard/songs` | Add a song (duplicate → `409`) |
| `PUT /api/dashboard/songs/:id` | Edit a song (also updates its copies in Draft and Active setlists) |
| `DELETE /api/dashboard/songs/:id` | Soft-delete a song |
| `POST /api/dashboard/songs/import` | Import a CSV file (sent as `text/csv`). The server parses and validates it, and returns the results. |
| `GET /api/dashboard/songs/export` | Download the library as CSV |

### Setlists and History

| Method and path | Purpose |
|---|---|
| `GET /api/dashboard/setlists?status=` | List setlists (Completed ones sorted for History) |
| `POST /api/dashboard/setlists` | Create a Draft |
| `GET /api/dashboard/setlists/:id` | A setlist with its entries |
| `PUT /api/dashboard/setlists/:id` | Edit name, date, venue, notes (and mode, while Draft) |
| `DELETE /api/dashboard/setlists/:id` | Delete a Draft |
| `POST /api/dashboard/setlists/:id/entries` | Add songs: `{ songIds }` (Draft, or Active Live Jukebox) |
| `DELETE /api/dashboard/setlists/:id/entries/:entryId` | Remove a song (Draft, or `not_requested` in Active Live Jukebox) |
| `PUT /api/dashboard/setlists/:id/order` | Reorder a Draft: `{ entryIds }` in the new order |
| `POST /api/dashboard/setlists/:id/copy` | Copy to a new Draft |
| `POST /api/dashboard/setlists/:id/activate` | Activate: `{ completeCurrent }` confirms completing an already-Active setlist |
| `POST /api/dashboard/setlists/:id/complete` | Complete |

### Show (the Active setlist)

| Method and path | Purpose |
|---|---|
| `GET /api/dashboard/show` | Performer view of the show: all entries with request details, song notes/key/file link, the latest undoable action's ID, and whether the auto-close window has passed. Uses ETags. |
| `POST /api/dashboard/show/entries/:entryId/played` | Mark the Now Playing entry played |
| `POST /api/dashboard/show/entries/:entryId/skip` | Skip the Now Playing or a queued entry |
| `POST /api/dashboard/show/add` | Add a song to the queue: `{ songId }` |
| `POST /api/dashboard/show/clear` | Clear the queue |
| `POST /api/dashboard/show/undo` | Undo: `{ actionId }` |
| `PUT /api/dashboard/show/requests` | Pause or resume requests: `{ open }` |

## Testing Approach

The queue engine is the riskiest code, so most testing effort goes there.

| Level | Tool | What it covers |
|---|---|---|
| **Unit** | Vitest | Pure logic in `packages/shared` and the front end: duration conversion, CSV parsing and validation, audience status mapping, wait estimates, search normalization (case, punctuation, leading "The"), My Requests matching |
| **Database** | Vitest against a real Postgres | Every queue operation and undo case in [data_model.md](data_model.md), the database rules (one Active setlist, one Now Playing, etc), and **simultaneous changes**: e.g. 20 requests for the same song at once must produce exactly one success; a request arriving during an undo must leave a consistent queue |
| **API** | Vitest with Fastify's `inject()` | Routes, validation, error codes, sign-in protection, and that audience responses never include private fields (`requested_by`, `request_notes`, `device_id`) |
| **End to end** | Playwright (M6) | A few critical flows in a real browser: an audience member requests a song and it appears in the performer's queue; the performer marks it played and undoes |
| **Manual** | Real phones | A rehearsal show before the first public Live Jukebox gig |

**Real Postgres, not mocks**, for database tests. Locking and the uniqueness rules are the point of those tests, and mocks can't check them.

- **Locally:** a Postgres container (`docker run` with one command) or a separate Neon "test" branch.
- **In GitHub Actions:** a Postgres service container, which is built in and free.
- Each test starts from empty tables.

## Local Development

Until M4, everything runs on the developer's computer:

- **`pnpm dev`** runs the Vite dev server (instant reloads) and Fastify (restarts on changes). Vite forwards `/api` calls to Fastify, so the app behaves like production's single address.
- **Database:** the Neon development branch, or optionally a local Postgres in Docker.
- **Google sign-in** works on `localhost`.
- **Production build:** run `pnpm build && pnpm start` regularly. This is the mode where Fastify serves the built Vue app, the part that differs from development, so running it locally keeps the M4 deploy uneventful.
- **Testing on phones:** start Vite with `--host` and open `http://<laptop IP>:5173` on a phone on the same Wi-Fi. This works for the audience pages. Two limits on plain `http://` addresses:
    - Google sign-in won't work (Google only accepts `localhost` or HTTPS return addresses), so test the dashboard on a phone through a free HTTPS tunnel (e.g. `cloudflared`) if needed.
    - Some browser features only exist on secure pages, such as `crypto.randomUUID()`. See the device ID fallback in [data_model.md](data_model.md#device-ids).

## Before Starting

**M0:**

- Create the GitHub repository.
- Create a Neon account and a development branch.

**By M1:**

- Create Google sign-in credentials in Google Cloud Console (with `localhost` as a return address).

**By M4:**

- Create a Render account.
- Get access to the domain's DNS settings in Squarespace.
