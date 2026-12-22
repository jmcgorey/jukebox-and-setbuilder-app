# Jukebox Architecture

This document records the technology decisions for the Live Jukebox app described in [jukebox_product_spec.md](jukebox_product_spec.md), and the reasoning behind them. The database design is described in [data_model.md](data_model.md), and the milestones, screens, endpoints and testing approach in [build_plan.md](build_plan.md).

## Guiding Principles

- **Own the code.** Business logic lives in our own TypeScript code, not in vendor-specific features (database rules, hosted functions, etc).
- **Stay portable.** Plain Node and plain Postgres, so we can move hosts without code changes.
- **Keep the infrastructure simple.** As few services as possible, with little to no server administration.
- **Cheap.** Free to start, with a clear upgrade path in the $5-10/month range.

## Stack Overview

| Layer | Choice |
|---|---|
| Front end | Vue 3 + Vite + TypeScript, Vue Router, Pinia |
| API | Fastify on Node (current LTS), TypeScript |
| Database | PostgreSQL |
| Database access | Drizzle ORM (with Drizzle migrations), using the standard Postgres driver |
| Validation | Zod schemas, shared between front end and API |
| Authentication | better-auth, with Google as the sign-in method |
| Testing | Vitest (front end and API) |
| CSV | Papa Parse (file format: [csv_format.md](csv_format.md)) |
| Fuzzy search | Fuse.js, in the browser |
| Hosting | Render (one web service for the app and API) + Neon (Postgres) |
| Code and deploys | GitHub; Render deploys on every push |

## Repository Layout

One repository, using pnpm workspaces:

```
apps/web        # Vue app (audience views + performer dashboard)
apps/api        # Fastify server (API + serves the built Vue app)
packages/shared # Shared types, Zod schemas, status enums
```

## Front End

- A single Vue app with two areas:
    - `/` -> Audience views (Song Request, Queue, Bio)
    - `/dashboard` -> Performer dashboard
- The dashboard code is loaded only when the dashboard is opened, so audience phones (often on weak venue Wi-Fi) download just the small audience part.
- No server rendering. The app is a single-page app; there's no need for search engine visibility.
- Audience search uses Fuse.js in the browser. The song list for a show is small enough to download once, which keeps search instant.
- The dashboard may use a component library (e.g. PrimeVue or Naive UI) for tables and forms, plus SortableJS/vuedraggable for reordering Manual setlists. The audience side stays hand-built and lightweight.

## API

- Fastify server written in TypeScript.
- Also serves the built Vue app, so the app and API share one address (`jukebox.<domain>` and `jukebox.<domain>/api`). This avoids cross-domain request and cookie configuration.
- **Stateless.** Nothing important is kept in server memory. All state lives in Postgres, so the server can sleep, restart, or move hosts without losing anything.
- Rate limiting on the song request endpoint from the start (`@fastify/rate-limit`): a normal limit per device ID, plus a much higher per-IP ceiling. Most of the audience shares the venue's Wi-Fi (one public IP), so a tight per-IP limit would block everyone. See [data_model.md](data_model.md#rate-limiting).

## Database

- PostgreSQL, accessed through Drizzle with the standard driver (`pg` or `postgres.js`). We deliberately avoid Neon's own serverless driver, so the database can move to any Postgres host by changing the connection string.
- Every performer-owned row records which performer it belongs to, so multiple performers can be supported later without a data migration.
- Completed setlists keep a copy of song details, so later library edits don't change history.
- **The once-per-show request rule is enforced in the database.** A request is a single conditional update ("set to `queued` only if still `not_requested`"). If two people request the same song at the same moment, exactly one succeeds and the other gets the "someone already requested it" error.

## Authentication

### MVP

- **better-auth**, a self-hosted library. Its data lives in our own Postgres, with tables generated as normal Drizzle migrations.
- **Google is the only sign-in method.** No passwords to store, no password reset flow, and the performer gets two-factor protection from their Google account.
- **Open sign-up is disabled.** Only emails on an allowed list (the performers table) can sign in. Anyone else is rejected.
- **Our own user table is the identity.** better-auth's `user` table lives in our Postgres, and app data points to that user ID (through `performers.user_id`), never to the Google account ID or email. Google is just one linked sign-in method.
- **Recovery script.** If the performer loses access to their Google account, a command-line script switches their allowed email to a different Google account, which they then sign in with. This avoids writing any custom sign-in code.
- **Google's requirements.** The app only asks Google for the basic sign-in scopes (`openid`, `email`, `profile`), so Google's app verification review isn't needed. Google's [API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) still applies: the app publishes a short privacy policy (see [the spec](jukebox_product_spec.md#privacy-policy)), and its address is listed in the Google sign-in settings when the app goes public. Without Google's optional "brand verification", the Google sign-in screen may show the domain instead of the app's name and logo, which is acceptable.
- Every dashboard API route requires a valid session.
- Audience members don't sign in. They get an anonymous ID stored on their device, which is sent with song requests for per-device rate limiting. "My Requests" is tracked on the phone itself (see [data_model.md](data_model.md#my-requests)).

### Later (when other musicians can sign up)

1. Email sign-in links (requires an email-sending service, e.g. Resend or Postmark, which we'd also need for invitations)
2. Passkeys (better-auth plugin)
3. Additional providers (Apple, Microsoft) if requested
4. Email and password only if there's real demand

Because sign-in methods are linked to our own users table, adding any of these is configuration, not a data migration.

## Live Updates

The spec's freshness targets (audience ~30 seconds, performer ~10 seconds, a user's own actions immediately) are met with polling for the MVP:

- Each show has a version number (`queue_version`) that changes whenever the show changes.
- Clients fetch the show on a timer using a standard HTTP ETag built from that version. If nothing has changed, the server answers `304 Not Modified` with no content, so each check is tiny. The browser handles the ETag automatically. See [data_model.md](data_model.md#live-updates-queue_version).
- Polling stops while the page isn't visible, and runs immediately when the page is reopened or after submitting a request.
- All refreshing goes through a single `refreshQueue()` function in the front end.

**Upgrade path:** Because the server stays running, we can later add Server-Sent Events. The server pushes "version changed" and the client calls the same `refreshQueue()`; the rest of the front end stays the same. If we ever run more than one server instance, Postgres `LISTEN/NOTIFY` can broadcast changes between them.

## Hosting

| Piece | Where | Cost |
|---|---|---|
| Vue app + API | One Render web service | Free to start; Render Starter (~$7/month) if the free tier's sleeping becomes a problem |
| Database | Neon Postgres | Free tier |
| Domain | Existing domain (DNS managed in Squarespace) | Already owned |

**Free-tier sleeping:** Render's free tier sleeps after ~15 minutes without traffic, and the first visit afterwards can take up to a minute. In practice, the performer opening the dashboard during setup wakes it, and audience polling keeps it awake during the show. Upgrading to Starter is a setting change.

Check current pricing and free-tier limits before relying on them; they change often.

### Domain Setup

- Add one CNAME record in Squarespace DNS: `jukebox.<domain>` -> the Render service. Render issues the HTTPS certificate.
- The main Squarespace site is unchanged. It can link to the jukebox, and the jukebox bio page can link back.
- The audience URL (and the printed QR code) is the root of `jukebox.<domain>`. Using the performer's own domain means the QR code keeps working even if we change hosts.
- The app should look up the current performer from a setting rather than assuming there's only one, to keep a future multi-performer version (e.g. `/p/<performer-name>` URLs on a separate domain) possible.

### Development Environment

- Use a free Neon **branch** as the development database (a copy that can be changed without touching production). No local Postgres install needed.
- Optional: run Postgres locally in Docker instead.
- Google sign-in credentials allow `localhost` as a return address for local development.

### Backups

- Neon's free tier includes a short restore window, which covers recent mistakes.
- The library's CSV export serves as a manual backup.
- Later: a scheduled GitHub Action that runs `pg_dump` and stores the result somewhere else.

## Upkeep Expectations

- **Day to day:** Close to none. Watch for emails from Render and Neon about plan changes.
- **Regularly:** Keep npm dependencies updated.
- **Occasionally:** Bump the Node version on Render; a major Postgres version upgrade every few years.

## Options Considered and Not Chosen

| Option | Why not |
|---|---|
| Supabase as the back end | Business logic would end up in database rules and stored functions; free projects pause after about a week of inactivity, which conflicts with an irregular show schedule |
| Serverless functions (Vercel, Netlify, AWS Lambda) | Can't easily hold the open connections needed for real-time updates later |
| Self-managed VPS | Requires server administration (security updates, backups, firewall, monitoring) that's outside our current experience. Remains a good future option, since the code is portable. |
| Cloudflare Pages for the front end | Adds a third service and a cross-domain setup; serving the Vue app from the API is simpler and fast enough for a local audience |
| Hosted auth (Clerk, Auth0) | Puts user data and sign-in pages on a vendor's platform |
| Oracle Cloud "Always Free" | Fiddly sign-up, and idle free servers can be reclaimed |

## Future Migration to a VPS

If we later want to self-host:

1. Deploy the same app to the server.
2. Copy the data across with `pg_dump` and restore.
3. Change the `jukebox.<domain>` DNS record.
