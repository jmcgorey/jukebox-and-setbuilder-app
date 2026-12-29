# Jukebox Data Model

This document describes the database design for the Live Jukebox app, and how the main operations work against it. See [jukebox_product_spec.md](jukebox_product_spec.md) for the product requirements and [architecture.md](architecture.md) for the technology choices.

## Conventions

- **Database:** PostgreSQL, accessed through Drizzle ORM. Schema changes are made with Drizzle migrations.
- **IDs:** UUIDs for all app tables, so IDs don't reveal how many records exist. Where order matters within a setlist, a separate per-setlist sequence number is used (see `queue_actions`).
- **Timestamps:** `timestamptz` everywhere. All "now" comparisons use the database clock.
- **Enumerations** (statuses, modes, etc) are stored as `text` with check constraints. The allowed values are defined once in `packages/shared` and used by the database schema, the API, and the front end.
- **Text limits** are enforced both by Zod validation and by database check constraints.
- API paths in this document are illustrative, not final.

## Tables

better-auth creates and manages its own tables (`user`, `session`, `account`, `verification`). We don't modify those. The app's own tables are below.

### `performers`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, pk | |
| `slug` | text, unique | Identifies the performer. The app picks the current performer by slug from a setting, which keeps a future `/p/<slug>` URL scheme possible. |
| `display_name` | text | |
| `owner_email` | text, unique | The email allowed to sign in (stored lowercase) |
| `user_id` | text, unique, null | References better-auth's `user.id`. Filled in on first Google sign-in. |
| `bio` | text | Bio page text |
| `tip_url` | text, null | Tip/donation link, shown on the bio page and the request confirmation |
| `links` | jsonb | `[{ label, url }]`, for the bio page |
| `auto_close_hours` | int, default 8 | How long a show stays live before requests close automatically |
| `created_at`, `updated_at` | timestamptz | |

**Sign-in:** open sign-up is disabled. On Google sign-in, a better-auth hook only allows the sign-in if the email matches a performer's `owner_email`, and links `user_id` on first sign-in. The first performer row is created by a seed script.

**Recovery:** if the performer loses access to their Google account, a command-line script changes `owner_email` to a different Google account and clears `user_id`. The performer then signs in with the new account, which links as usual. No custom sign-in code is involved.

### `songs` (the Song Library)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, pk | |
| `performer_id` | uuid → `performers` | |
| `title` | text, required | |
| `artist` | text, required | |
| `album` | text, null | |
| `release_year` | smallint, null | |
| `key` | text, null | |
| `notes` | text, null | |
| `duration_seconds` | int, null | Entered and displayed as m:ss |
| `file_url` | text, null | Link to the chart/file |
| `tags` | text[], default `{}` | Trimmed; duplicates removed (case-insensitive) |
| `needed_performers` | text[], default `{}` | Other musicians needed for, or able to join in on, the song |
| `created_at`, `updated_at` | timestamptz | |
| `deleted_at` | timestamptz, null | Soft delete (see [Deleting a Song](#deleting-a-song)) |

### `setlists`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, pk | |
| `performer_id` | uuid → `performers` | |
| `name` | text, required | |
| `show_date` | date, null | |
| `venue` | text, null | |
| `notes` | text, null | |
| `mode` | `manual` \| `jukebox` | |
| `status` | `draft` \| `active` \| `completed` | |
| `requests_open` | bool, default true | The pause/resume requests toggle |
| `activated_at` | timestamptz, null | |
| `completed_at` | timestamptz, null | |
| `queue_version` | int, default 0 | Increases on every change to the show (see [Live Updates](#live-updates-queue_version)) |
| `copied_from_id` | uuid → `setlists`, null | The setlist this one was copied from |
| `created_at`, `updated_at` | timestamptz | |

### `setlist_entries`

One Song within one Setlist. This is where song statuses and request details live.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, pk | |
| `setlist_id` | uuid → `setlists` | Deleted along with its setlist |
| `song_id` | uuid → `songs` | Songs are soft-deleted, so this never dangles |
| `title`, `artist`, `album`, `release_year`, `duration_seconds` | | Copy of the song's details (see [Song Details Copies](#song-details-copies)) |
| `position` | int | Order in the Setlist Builder (used by Manual setlists) |
| `status` | `not_requested` \| `queued` \| `playing` \| `played` \| `skipped` | |
| `queue_position` | int, null | Order in the queue. Set when the entry joins the queue. |
| `source` | `audience` \| `performer`, null | Who put the entry in the queue |
| `requested_by` | text, null, ≤ 50 chars | Audience "Requested By" field |
| `request_notes` | text, null, ≤ 280 chars | Audience "Request Notes" field |
| `device_id` | uuid, null | The requester's anonymous device ID, used for rate limiting (see [Device IDs](#device-ids)) |
| `requested_at` | timestamptz, null | When the entry joined the queue |
| `started_at` | timestamptz, null | When it became Now Playing |
| `finished_at` | timestamptz, null | When it was marked played or skipped. Setlist History is ordered by this. |

"In the setlist, but not in the queue" is `not_requested` in both modes. This lets "add to queue" and "clear queue" work the same way for Manual and Live Jukebox setlists.

### `queue_actions` (undo history)

A record of each performer queue action, storing only what changed (not a copy of the whole queue).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, pk | Sent by the Undo button to identify the action |
| `setlist_id` | uuid → `setlists` | |
| `seq` | int | 1, 2, 3… within each setlist; the latest action has the highest `seq`. Assigned as "highest + 1" while the setlist row is locked, so there are no races. |
| `kind` | `played` \| `skipped` \| `added` \| `cleared` | |
| `changes` | jsonb | For each affected entry: its state before and after the action (see below) |
| `created_at` | timestamptz | |
| `undone_at` | timestamptz, null | Set when the action is undone |

Example `changes` for "mark played" on song A, which automatically advanced song B:

```json
[
  { "entryId": "A",
    "before": { "status": "playing", "finishedAt": null },
    "after":  { "status": "played",  "finishedAt": "2026-11-23T21:04:00Z" } },
  { "entryId": "B",
    "before": { "status": "queued",  "startedAt": null },
    "after":  { "status": "playing", "startedAt": "2026-11-23T21:04:00Z" } }
]
```

Each before/after state includes every column the action changed (status, queue position, timestamps, and request details for `cleared`).

Action order is tracked per setlist (`seq`) rather than with a global counter. Order only matters within one show, and a global counter sent to the browser would reveal how much activity the whole system has.

Only performer actions are recorded here. Audience requests are not, so the performer's Undo button never removes someone's request. Request history is still available from the entries themselves (`requested_at`, `source`, `requested_by`, `device_id`).

## Rules Enforced by the Database

| Rule | How |
|---|---|
| Only one Active setlist per performer | Unique index on `setlists (performer_id)`, applied only to rows where `status = 'active'` |
| A song appears at most once per setlist, and so can be requested at most once per show | Unique constraint on `setlist_entries (setlist_id, song_id)` |
| At most one Now Playing song per show | Unique index on `setlist_entries (setlist_id)`, applied only to rows where `status = 'playing'` |
| Undo actions are numbered uniquely within each setlist | Unique constraint on `queue_actions (setlist_id, seq)`. This also serves as the index for finding the latest action. |
| No duplicate songs in the library | Unique index `songs_title_artist_unique` on `songs (performer_id, lower(title), lower(artist))`, ignoring deleted songs |
| Valid statuses, modes and text lengths | Check constraints |

**Removing the duplicate-song rule later:** this rule may turn out to be too strict for the performer. It's deliberately easy to remove:

- It's a single named index. Removing it is a one-line migration.
- The API turns a violation into a friendly "this song is already in your library" message.
- CSV import (see [csv_format.md](csv_format.md)) checks for duplicates in one shared function. If the rule is removed, that function changes from "block" to "warn".

Other useful indexes: `songs (performer_id)`, a GIN index on `songs (tags)`, and `setlist_entries (setlist_id, status, queue_position)`.

## Values Worked Out on the Fly

These are not stored; the API works them out when needed.

**Is the show live?** A setlist is live while `status = 'active'` and the current time is before `activated_at + auto_close_hours`. This is how auto-close works, with no scheduled jobs:

- While the show is live, the audience page shows the show.
- After the window passes, requests are closed, the audience page shows "No show right now", and the dashboard asks the performer to complete the setlist.

**Are requests open?** The show is live, `mode = 'jukebox'`, and `requests_open = true`.

**What the audience sees for each status:**

| Status | Audience sees |
|---|---|
| `not_requested` | Available |
| `queued` | Requested |
| `playing` | Now Playing |
| `played` | Played |
| `skipped` | Unavailable (never shown in the audience's Already Played list) |

**Queue position and wait estimate** for the request confirmation: counted from the `queued` entries ahead of the new one, with durations added up where available.

## Queue Operations

### The common pattern

Every change to a show's queue runs as a single database transaction:

1. **Lock the setlist row** (`SELECT … FOR UPDATE`). Changes to one show then happen one at a time, so simultaneous requests and actions can't interfere with each other. Whichever arrives second waits a few milliseconds and runs against the updated state.
2. Make the change.
3. **Fill the Now Playing slot:** if no entry is `playing` and at least one is `queued`, promote the `queued` entry with the lowest `queue_position` to `playing` and set its `started_at`.
4. For performer actions, record the before/after states of every changed entry in `queue_actions` with the setlist's next `seq`, including any promotion from step 3.
5. Increase `queue_version`.

Step 3 is one shared helper. It covers every auto-advance case in the spec: marking a song played, skipping it, a request arriving when nothing is Now Playing, the performer adding a song, and activating a setlist.

### Audience request

Before the transaction starts, the request must pass the [rate limits](#rate-limiting).

1. Lock the setlist. If requests aren't open, fail with "requests are closed".
2. Run a conditional update:
   ```sql
   UPDATE setlist_entries
   SET status = 'queued', queue_position = <highest + 1>, source = 'audience',
       requested_by = $name, request_notes = $notes, device_id = $deviceId, requested_at = now()
   WHERE id = $entryId AND setlist_id = $setlistId AND status = 'not_requested'
   ```
   If no row changes, the song is no longer available, so fail with the "someone already requested this song" error.
3. Fill the Now Playing slot.
4. Increase `queue_version`. (No `queue_actions` record; see above.)
5. Respond with the new entry's `id` and `requested_at` (saved on the phone for [My Requests](#my-requests)), plus its queue position and wait estimate.

### Mark played / Skip

- **Now Playing song:** it becomes `played` or `skipped`, and `finished_at` is set. The next song moves up through the fill step.
- **Queued song (skip only):** it becomes `skipped`, and `finished_at` is set.

Recorded in `queue_actions` as `played` or `skipped`.

The request names the entry it acts on. If that entry isn't in the expected state anymore (e.g. "mark played" for an entry that's no longer Now Playing), the server refuses. This protects against double taps marking two songs played.

### Performer adds a song

- A `not_requested` entry becomes `queued` at the end of the queue, with `source = 'performer'`.
- In either mode, the performer can add any library song. If it isn't in the setlist yet, a new entry is created for it. Its "before" state is recorded as "didn't exist", so undoing the add deletes the entry again (rather than leaving it in the setlist, where it would become Available to the audience in Live Jukebox mode).

Recorded as `added`.

### Clear queue

The performer confirms first. Then every `queued` entry (but not the Now Playing one):

- becomes `not_requested`, and so Available again in Live Jukebox mode
- has its `queue_position` and request details cleared

Recorded as `cleared`, with the full previous state (including request details) of every cleared entry.

### Pause / resume requests

Sets `requests_open` and increases `queue_version`. Not undoable.

### Undo

The Undo button sends the ID of the action it expects to undo: `POST /api/show/undo { actionId }`.

1. Lock the setlist.
2. Load the latest action that hasn't been undone (the highest `seq` for this setlist where `undone_at` is null). **If its ID doesn't match `actionId`, refuse** and have the client refresh. This protects against surprises when the dashboard is open on more than one device.
3. **For `played`, `skipped` and `added`:** check that every affected entry is still in its recorded "after" state. If not, refuse with "can't undo". Audience requests can't cause a mismatch here, because they only touch `not_requested` entries; this check is a safety net.
4. **For `cleared`:** restore every cleared entry exactly as it was (original position, requester and notes), even if someone re-requested the song in the meantime. That second request is overwritten. There are two exceptions:
    - An entry that has since been marked `played` or `skipped` is left as it is.
    - An entry that no longer exists is skipped. This happens if the song was removed from the setlist, or deleted from the library, after the clear.
5. **Freeing up Now Playing:** if undo needs to put an entry back into `playing` and a different entry is currently `playing`, that other entry goes back to the **top of the queue** (`queue_position` lower than every other queued entry). This happens when a request arrived while nothing was Now Playing:
    - 9:00: the performer marks A played. The queue is empty, so nothing is Now Playing.
    - 9:01: someone requests C, so C becomes Now Playing.
    - 9:02: the performer undoes. A returns to Now Playing, and C becomes the next song up.

    This is the same rule the spec uses for restoring a song to Now Playing (Post-MVP).
6. Restore each entry's "before" state (an entry whose "before" state is "didn't exist" is deleted), and set `undone_at`.
7. Fill the Now Playing slot.
8. Increase `queue_version`.

Pressing Undo again undoes the next most recent action. Undo itself is not recorded (there is no redo).

## Setlist Operations

### Activate

The performer confirms first. In one transaction:

1. If another setlist is Active, complete it (as described below). The confirmation tells the performer this will happen.
2. Set `status = 'active'`, `activated_at = now()`, `requests_open = true`.
3. **Manual:** every entry becomes `queued`, with `queue_position` taken from `position`.
4. **Live Jukebox:** entries stay `not_requested`.
5. Fill the Now Playing slot. For Manual setlists, the first song becomes Now Playing.
6. Increase `queue_version`.

### Complete

The performer confirms first.

- If an entry is `playing`, it's marked `played` and its `finished_at` is set.
- Set `status = 'completed'` and `completed_at = now()`.
- Increase `queue_version`.

Entries still `queued` stay as they are. Setlist History shows only `played` and `skipped` entries, ordered by `finished_at`.

The Setlist History list sorts setlists by `show_date`, falling back to `completed_at` when no show date was set.

### Edit while Active

- **Live Jukebox, adding songs:** creates new `not_requested` entries.
- **Live Jukebox, removing songs:** deletes the entry if it's `not_requested`. Entries already in the queue, playing, or played are left alone (the performer can skip a queued one).
- **Manual:** songs are added through "performer adds a song" above.

Each edit increases `queue_version`, since the audience's song list changes.

### Copy

Creates a new Draft with the same mode and builder order (`position`), and `copied_from_id` set to the original. Every entry starts as `not_requested`. Song details are copied fresh from the library, and deleted songs are left out. "Build a new setlist from history" uses the same operation on a Completed setlist.

### Delete

Only Draft setlists can be deleted. Their entries are deleted with them.

## Song Details Copies

Each entry keeps its own copy of the song's title, artist, album, release year and duration, made when the entry is created.

- **All displays read from the entry's copy:** the audience views, the performer queue, and Setlist History. There's one place to read from.
- **Library edits flow to Draft and Active setlists only.** When a song is edited, its copies are updated in entries whose setlist is `draft` or `active`, and those setlists' `queue_version` is increased. Completed setlists keep the details as they were when the show happened.
- **Performer-only details** (key, notes, file link, needed performers) aren't copied. The performer queue reads them straight from the song.

### Deleting a Song

Songs are soft-deleted: `deleted_at` is set, and the song is hidden from the library and search. The row stays, so history (and future play statistics) stay linked. When a song is deleted:

- It's removed from Draft setlists.
- In an Active Live Jukebox setlist, it's removed if it's still `not_requested`. If it's already queued, playing or played, it stays.
- Completed setlists are unchanged.

## Live Updates (`queue_version`)

`queue_version` is a single number on the setlist, not a copy of the queue. It increases with every change to the show: requests, performer actions, undo, pause/resume, edits while Active, and library edits that affect the show. Its only job is to let clients cheaply check whether anything changed.

Clients fetch the show with a standard HTTP ETag:

```
GET /api/show/queue
If-None-Match: "<setlistId>:<queue_version>"

→ 304 Not Modified    nothing changed; tiny response
→ 200 + show data     with the new ETag
```

The setlist ID is part of the ETag so that switching to a different setlist always counts as a change.

- The audience endpoint and the performer endpoint both use this scheme.
- Responses are sent with `Cache-Control: no-cache`, meaning "check with the server every time". The browser then handles the ETag automatically: it sends `If-None-Match` on the next `fetch()`, and on a 304 it gives the code its cached copy. The front-end code is a plain `fetch()`.
- The server reads only `queue_version` to choose between 304 and 200. It builds the full response only when something changed.
- **The audience response is the same for everyone.** It includes each entry's `id` and `requested_at` (used by [My Requests](#my-requests)), but never `requested_by`, `request_notes` or `device_id`.
- Polling intervals and pausing follow the spec's freshness targets: audience ~30 seconds, performer ~10 seconds, nothing while the page is hidden.
- **Later:** with Server-Sent Events, the server pushes "version changed" and the client makes the same request.

## Device IDs

Audience members don't sign in. The browser creates a random anonymous ID on first visit and keeps it in localStorage:

```ts
function getDeviceId(): string {
  try {
    let id = localStorage.getItem('jukebox.deviceId');
    if (!id) {
      id = randomUuid(); // crypto.randomUUID() when available, otherwise a fallback (see below)
      localStorage.setItem('jukebox.deviceId', id);
    }
    return id;
  } catch {
    // localStorage can be unavailable (some private modes or locked-down browsers)
    return (sessionFallbackId ??= randomUuid());
  }
}
```

**Why a fallback is needed:** browsers only provide `crypto.randomUUID()` on secure pages (HTTPS or `localhost`). In production the app is always on HTTPS, but during development, phones testing against a laptop's dev server over plain `http://192.168.x.x` don't have it. Without a fallback, the device ID code would fail there. The fallback produces a valid random UUID by other means, so the ID works the same everywhere.

- Sent only with song requests, in a header (e.g. `X-Device-Id`), and stored on the entry.
- Used for per-device [rate limiting](#rate-limiting) now, and possibly a per-show request limit later (a Nice-to-have in the spec).
- **It's a convenience, not security.** Anyone can clear or make up an ID, which is why there's also a per-IP limit.
- It contains no personal information, and is never sent to other users.

## My Requests

"My Requests" is tracked entirely on the phone. The server doesn't tailor responses to each device.

1. After a successful request, the response includes the new entry's `id` and `requested_at`. The phone saves that pair in localStorage, along with the setlist ID.
2. When showing the queue, the phone highlights entries whose `id` and `requested_at` both match a saved pair.
3. Matching on `requested_at` as well means that if a song is cleared and then requested by someone else, it isn't highlighted on the first person's phone. If the clear is undone, the original `requested_at` comes back, and so does the highlight.

- Saved pairs from other setlists are discarded.
- If storage is unavailable or cleared, the person just loses the highlighting. Nothing else is affected.

## Rate Limiting

Applied to the song request endpoint, using `@fastify/rate-limit`:

- **Per device ID:** the normal limit, e.g. 5 requests per minute.
- **Per IP address:** a much higher ceiling, e.g. 60 requests per minute. Most of the audience shares the venue's Wi-Fi, and so a single public IP address. A tight per-IP limit would block everyone; the ceiling only stops scripted abuse.
- Requests without a device ID are limited by IP only.

The exact numbers will be tuned once the app is used at real shows.

## Decisions Log

| Decision | Choice |
|---|---|
| Clearing the queue | Cleared songs become Available again |
| Undoing a clear | Restores everything exactly as it was, overwriting any re-request made in between (except songs since marked played or skipped) |
| Completing a show with a song Now Playing | That song is marked `played` |
| Duplicate library songs (same title and artist) | Blocked, using a single named index that's easy to remove |
| Audience requests and undo | Requests increase `queue_version` but aren't in the undo history |
| Undo needs Now Playing, but another song is there | The other song goes back to the top of the queue |
| Undo of an action that's no longer the latest | Refused; the client refreshes |
| Undo action order | UUID IDs, with a per-setlist `seq` number for order |
| Auto-close | Worked out from `activated_at + auto_close_hours`; no scheduled jobs |
| Song details in setlists | Copied into each entry; library edits flow only to Draft and Active setlists |
| Deleting songs | Soft delete |
| My Requests | Tracked on the phone (entry `id` + `requested_at`); queue responses are the same for everyone |
| Rate limiting | Per device ID, with a much higher per-IP ceiling (venues share one IP) |
| Sign-in recovery | Script switches `owner_email` to another Google account; no custom sign-in code |
| Setlist History order | By `show_date`, falling back to `completed_at` |
| Performer adding songs not in the setlist | Allowed in both modes; undoing the add removes the song from the setlist again |
| CSV duration | Separate minutes and seconds columns, converted on import/export (see [csv_format.md](csv_format.md)) |
| Session IP address and browser | Not stored: cleared before each session is saved. **Revisit later:** they could help confirm a sign-in is genuine, or show the performer their recent sign-ins |
