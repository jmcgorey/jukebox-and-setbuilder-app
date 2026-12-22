# Jukebox Product Spec

This document outlines the product spec for a live jukebox/setbuilder app for musicians who play live music. It attempts to outline all of the requirements for both the audience-facing and musician-facing portions of the app.

## General

In general, this app is divided into two parts:

- The Live Jukebox that the audience sees, which allows them to:
    - Make song requests
    - View the upcoming song queue
    - View performer information/donation links/etc
- The Performer's dashboard, which allows them to:
    - View and manage the song queue
    - Configure setlists to facilitate the live jukebox shows
    - Build and manage a song library that they can use for building setlists
    - Configure performer bio information
    - Do anything else they need to do to configure the shows

Please view the below sections for more information on the different parts.

For now, this product is intended to serve just one musician, but it should be built to accommodate multiple performers in the future if needed. (In practice: data should record which performer it belongs to, but no multi-performer screens are needed yet.)

### Terminology

These terms are used consistently throughout this spec:

- **Song** -> An entry in the Performer's Song Library (a song they know how to play)
- **Setlist** -> A named selection of Songs from the library, configured in either Manual or Live Jukebox mode
- **Setlist Entry** -> One Song within a specific Setlist. Song statuses (`queued`, `played`, etc) belong to the Setlist Entry, not to the Song itself. The same Song can be `played` in last week's Setlist and `not_requested` in tonight's.
- **Show** -> The period during which a Setlist is Active. One gig = one Setlist = one Show. Breaks during a gig are handled by pausing requests, not by switching Setlists.

Only one Setlist can be Active at a time.

### Live Updates

Both the audience and performer views should update on their own, without anyone needing to refresh the page. Targets:

- Audience views reflect changes within ~30 seconds
- Performer views reflect changes within ~10 seconds
- A user's own actions (making a request, marking a song played, etc) are reflected immediately
- Pages should not keep updating in the background while they aren't visible (e.g. phone locked or in a pocket), to save battery and data
- Pages should update immediately when they're opened/reopened, and right after an audience member submits a request

These freshness targets are about the experience, not correctness. Preventing duplicate requests is handled by the server rejecting a request for a song that's no longer available (see [Requesting a song](#requesting-a-song)), regardless of how stale a user's screen is.

## The Audience Portion

When using the "live jukebox" mode, audience members will be able to request songs for the performer to play. They will also be able to see what is coming up in the queue.

### Access

These are the requirements for how the Audience members will be able to access the app

- They should be able to access the app via a web page. No mobile app needed
- They will most likely be using a mobile web browser to view the app, so it should be optimized for that experience
- Ideally, we should not need to require a login for audience members.
- Ideally the performer uses one url that can be reused for every show they do.
    - This simplifies the performer's job of providing the link, since they can just print out one link or QR code and keep reusing it

### What the Audience Sees

Because the same URL is reused for every show, people will visit it at all sorts of times. The page should handle each of these states:

| State                                        | What the audience sees                                                                                            |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| No Active Setlist                            | A "No show right now" message, plus the Performer Bio page                                                        |
| Active Manual Setlist                        | A "No requests tonight" message, plus the Performer Bio page                                                      |
| Active Live Jukebox Setlist, requests open   | The full experience: Song Request view, Audience Queue, Performer Bio                                             |
| Active Live Jukebox Setlist, requests paused | Song Request view and Audience Queue are visible, but requesting is disabled with a "Requests are paused" message |

An Active setlist that's past its auto-close window (see [Configuring Setlist State](#configuring-setlist-state)) is treated the same as No Active Setlist.

### Rules

- Songs are put into the queue on a first-come, first serve basis. (FIFO queue)
- Any given song can only be requested once per show. Once it's in the queue, it can't be requested again
- For now, an audience member can request an unlimited number of songs per show. This may need to be restricted in the future. (There is a short-term rate limit, e.g. a few requests per minute per device, to slow down spam.)

### Views

The audience-member experience will be subdivided into these parts:

- The Song Request view
- The Audience queue
- Performer bio page

Users should be able to navigate intuitively between them, but only one needs to be open at a time.

The page should show a small header with the show's name/venue and whether requests are currently open.

#### Song Request View

Audience members will be able to search and browse through the list of songs that the performer has made available for this show.

- There is a single search box that matches against both song title and artist name
- Before the user types anything, the full list of available songs is shown (alphabetical by title), so people who don't know what they want can browse
- Results should be reasonably fuzzy-matched (i.e., results should show if the query is close enough). At minimum, matching should ignore case, punctuation, and a leading "The"
- Results should display the Title and Artist, plus Album and release year when provided, to help the user make their selection
- A user should be able to click on a result to request the song (see [Requesting a song](#requesting-a-song) section below for more details)
- Song results should display the audience-facing [status](#song-statuses) of a song, and disable further requests if appropriate

[Post-MVP] **Browse by artist**: A secondary way to find songs. The user picks an artist (list shows the artist's name and how many of their songs are available), then sees all of that artist's available songs alphabetically, and can search within them. They should be able to back out to the artist list. Keep in mind this is the set of songs by the artist that the performer has configured for this show, not the total set of songs by the artist in general.

##### Song Statuses

Since songs can only be requested once per show, we need to track the status of each Setlist Entry. That way, we can disable requests for songs.

These are the states a Setlist Entry can be in:

- `not_requested` -> No one has requested the song yet
- `queued` -> The song has been requested (or added by the performer), but not yet played
- `playing` -> The song the performer is currently playing
- `played` -> The performer has finished playing the song
- `skipped` -> The performer skipped the song

In a Live Jukebox Setlist, entries start as `not_requested`. In a Manual Setlist, entries start as `queued`, in the order configured in the Setlist Builder.

Only songs in the `not_requested` state should be requestable.

`skipped` is kept separate from `played` so that the Setlist History accurately reflects what was actually played, and so the Performer can find and bring back a song they skipped "for now".

**Audience-facing statuses**: The audience doesn't see the internal statuses directly. They see a simplified version:

| Internal status | Audience sees |
| --------------- | ------------- |
| `not_requested` | Available     |
| `queued`        | Requested     |
| `playing`       | Now Playing   |
| `played`        | Played        |
| `skipped`       | Unavailable   |

Skipped songs never appear in the audience's "Already Played" list, since that would tell the audience they were played.

##### Requesting a song

The UI will display a form for the audience member to fill out to request the song and get it in the queue. This will have an optional field for "Requested By" and an optional field for "Request Notes". These are just fields that the user can fill out so the performer can know who requested the song and can riff off of the notes, but the audience member shouldn't be required to enter them.

An audience member should not be able to request a song if it has already been queued, played, or skipped, or if requests are paused.

If a song is queued by someone else while an audience member is requesting a song, they should get an error when they hit the request, apologizing that someone else has already requested the song.

After a successful request, the audience member should see a confirmation that includes:

- Their song's position in the queue (e.g. "You're #4 in line")
- An estimated wait time, if the songs ahead of it have durations entered
- A link to the Performer's tip/donation page, if one is configured

**My Requests**: The app should remember which songs were requested from this device (no login required), and highlight them in the Audience Queue so people can easily see where their songs are. This is tracked on the phone itself (see [data_model.md](data_model.md#my-requests)).

#### Audience Queue View

The audience should be able to see what is coming up for the show.

They should be able to see:

- The "Now Playing" song, with Title, Artist, Album, Year
- The upcoming queue, with Title, Artist, Album, and Year for each song
- An expandable "Already Played" list, containing the songs that have already been played this show. Closed by default. Skipped songs are not included.

They should not be able to see who requested songs or the request notes. Those should be performer-facing only

#### Performer Bio Page

This one may be optional. It could contain anything the performer wants to include, like:

- A link to their own website
- A link to a donation page/Venmo/Paypal if audience members want to tip them
- An explanation of the current show, etc

For the MVP, this can be a simple block of text plus a list of links.

#### Privacy Policy

A short, plain-language privacy page, linked from the bio page. It's needed for two reasons:

- **Google sign-in:** Google's [API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) requires apps that use Google sign-in to publish a privacy policy, and to list its address in the Google sign-in settings once the app is public.
- **The audience:** song requests collect a name, notes, and an anonymous device ID, so audience members should be able to see what's kept and why.

It should cover:

- **Performer:** the email address from Google sign-in, used only to sign in. Nothing else from the Google account is requested or stored.
- **Audience:** the optional name and notes on a request (shown only to the performer, never to other audience members), and the anonymous device ID (used to limit requests and to show "My Requests"; it doesn't identify the person). Request details are kept as part of the show's history.
- Nothing is sold or shared, and there's no advertising or tracking.
- How to get in touch with questions or to ask for data to be removed.

The text is part of the app, not edited from the dashboard, because it describes how the app works. It only needs updating if the app starts collecting something new.

## The Performer Dashboard

The Performer Dashboard has several features, including:

- A way to create a library of all songs the performer knows
- A way to use those songs to build setlists in two modes:
    - Live Jukebox mode: The audience view becomes enabled and audience members can make song requests
    - Manual mode: There is no audience request view, the performer builds the queue on their own
- A way to mark a setlist as active
- A "performer" queue that the performer uses to play through the songs
- A way to view the history of played setlists, to know what was played at which show

### Access

The Performer Dashboard should be behind an authentication layer. Only the performer should be able to access their song library/setlist builder/active queue/anything else.

[Post-MVP] Perhaps a superadmin could have access to these as well.

The Performer should be able to access the dashboard from a web browser. The library/setbuilder functions are probably best to be optimized for the desktop experience, where the queue could be either mobile view or desktop view.

### Song Library

The Performer should be able to enter songs that they know how to play into the dashboard.

Song entries should include:

- Title (Required)
- Artist (Required)
- Album (Optional)
- Release Year (Optional)
- Keywords/Tags (Optional)
- Key (Optional)
- Notes (Optional)
- Duration (Optional) - enter as mins/secs & convert for db storage. Always display as mins/secs.
- Needed Performers (Optional) - Other musicians who are needed for the song, or who could join in on it (e.g. the pianist or saxophonist who sometimes sits in with the Performer). This helps the Performer pick songs for shows where those musicians are or aren't available. This could also just be handled with tags.
- File Link (Optional) - A link to an external resource containing a file for the song/chart. This lets the Performer quickly open the file from the queue and not need to search for it.

The Performer should be able to enter and edit songs one at a time.

There should also be a bulk create operation via csv file imports. For the MVP, CSV import only creates new songs. [Post-MVP] Bulk editing existing songs via CSV (this requires a reliable way to match each row to an existing song, such as an ID column).

The Performer should be able to export their full library as a CSV file (e.g. as a backup).

See [csv_format.md](csv_format.md) for the CSV file format and import/export rules.

This view should probably be searchable/filterable so the performer can easily tell what they've already entered.

Editing or deleting a Song in the library should not change the history of past setlists. Completed setlists should keep a copy of the song details as they were when the setlist was played.

### Setlist Builder

A Performer should be able to take the songs that they've configured in the Song Library and select a subset of them to bundle into a setlist. The setlist can be configured in one of the following modes:

- Manual mode: The Performer chooses an ordered list of songs and populates their own queue to play through
- Live Jukebox mode: The Performer chooses an unordered list of available songs, and audience members can make song requests for the Performer to play

The Performer should be able to name the Setlist so that it is easily identifiable. Setlists should also have these optional fields:

- Date
- Venue
- Notes

Setlists should also be easily copyable, so that the performer can take an existing setlist and tweak it instead of starting from scratch every time.

Finally, setlists should have a status to indicate where they are in their lifecycle:

- Draft -> The setlist is still being worked on
- Active -> The setlist is currently being played (this is the Show)
- Completed -> The setlist has been played and is now finished. The Performer should be able to view the setlist's history in the dashboard.

#### Searching For Songs

The Performer should be able to build setlists by searching through their Song Library and choosing which songs to add.

Ideally, the search feature should be pretty robust, and songs should be searchable by title, artist, release year, album, and tags/keywords. We can potentially make this logic reusable between this and the Song Library.

#### Ordering Songs

Songs need to be ordered for Manual setlists, but order does not matter for Live Jukebox setlists.

Songs should be fairly easy to reorder for Manual setlists, and it should be clear what order they will be in for when the queue is generated.

#### Configuring Setlist State

There should be intuitive controls for configuring the setlist's state. It should be clear when a setlist is in Draft mode, when it is moving to Active (there should be a confirmation), and when it's moving from Active to Completed.

- **Draft -> Active**: Requires a confirmation. If another setlist is already Active, the confirmation should say so and ask the Performer to mark that one Completed first (or do it as part of the same confirmation).
- **Editing while Active**: Rather than moving an Active setlist back to Draft, the Performer can edit it while it's Active. For Live Jukebox setlists, this means adding or removing available songs. Removing a song that's already been requested doesn't remove it from the queue (the Performer can skip it). For Manual setlists, the Performer can add songs to the queue on the fly (see [Performer Queue](#performer-queue)).
- **Active -> Completed**: Requires a confirmation.
- **Forgotten Active setlists**: If a setlist has been Active for more than a set number of hours (e.g. 8), requests close automatically and the Performer is prompted to mark it Completed the next time they open the dashboard. This keeps last week's queue from showing up at the reused URL.
- **Deleting**: Only Draft setlists can be deleted. Completed setlists are kept to preserve the history.

### Performer Queue

Once there is an Active setlist chosen, the Performer should be able to view the queue of songs to play.

In the case of a Manual setlist, the queue is built in order of what was configured in the setlist builder.

For a Live Jukebox setlist, songs will be in the order that requests come in.

In both modes, the Performer can add songs to the queue themselves (e.g. as filler when no one has requested anything, or to play their own picks). Performer-added songs go to the end of the queue. The Performer can add any song from their library; if it isn't already in the setlist, it's added to the setlist as well. In Live Jukebox mode, a performer-added song is marked `queued` like any other request, so the audience can't request it again.

**Now Playing advances automatically**: When the Performer marks the Now Playing song as played or skipped, the next song in the queue automatically becomes Now Playing. If nothing is Now Playing when a song is added to the queue (e.g. the queue had run empty), it becomes Now Playing immediately.

In both cases, the Performer should be able to see:

- What is the "Now Playing" song
- What songs are coming up in the queue
- What songs have already been played (in an expandable section)
- What songs have been skipped (in an expandable section)

They should also be able to:

- Pause and resume audience requests (Live Jukebox mode), e.g. during a break or near the end of the show
- Clear all queued songs at once (e.g. if someone spams requests), with a confirmation
- Undo their last queue action (marking played, skipping, adding a song, or clearing the queue)
- Mark the Setlist as complete

### Now Playing Song

For the "Now Playing" song, the Performer should be able to:

- Click on a link/button to open the chart file for the song, if it was provided
- View basic song data (Title, Artist, Album, Year, Key, etc)
- View who requested the song and their included notes, if any
- View any notes configured on the original Song record (maybe in an expandable section)
- Mark the song as played
- Skip the song
- [Post-MVP] Reorder the song behind something else in the queue

#### Queued Songs

For the queued songs, the Performer should be able to:

- View basic song data (Title, Artist, Album, Year, etc)
- View who requested the song and their included notes, if any
- Skip the song
- [Post-MVP] be able to reorder the upcoming queue

#### Already Played Songs

For the "Already Played" songs, the Performer should be able to:

- View basic song data (Title, Artist, Album, Year, etc)
- [Post-MVP] Set a song as "Now Playing" (in case they accidentally marked it as complete). For the MVP, "Undo last action" covers the common mistake.

#### Skipped Songs

For the "Skipped" songs, the Performer should be able to:

- View basic song data (Title, Artist, Album, Year, etc)
- [Post-MVP] Set a song as "Now Playing" (in case they accidentally marked it as skipped, or skipped it "for now"). For the MVP, "Undo last action" covers the common mistake.

When a song is restored to Now Playing (Post-MVP), the song that was Now Playing goes back to the top of the queue.

### Setlist History

The Performer should be able to go back and view what they played at what show. For the MVP, this is a list of Completed setlists sorted by date (the show date, or the completion date if no show date was set), showing the name, date, and venue. [Post-MVP] Search by name, venue, date, or song.

The Performer should be able to view the order the songs were played in (or skipped), with at least the Title and Artist of the song displayed.

The Performer should be able to start building a new Setlist off of the historical record of one (this is the same as copying a setlist).

## MVP Scope

### In the MVP

- Song Library: single entry/edit, CSV import (create only), CSV export, search/filter
- Setlist Builder: Manual and Live Jukebox modes, ordering for Manual, copy setlist, Draft/Active/Completed lifecycle, edit while Active, Draft-only delete, auto-close of forgotten Active setlists
- Audience: single search with fuzzy matching, browsable full list, request form, request confirmation (position, wait estimate, tip link), My Requests, Audience Queue, Performer Bio, Privacy Policy, all "What the Audience Sees" states
- Performer Queue: auto-advancing Now Playing, performer-added songs, skip, pause/resume requests, clear queue, undo last action, chart file link
- Setlist History: list by date, view played/skipped order
- Live updates meeting the freshness targets

### Post-MVP

- Browse by artist (artist drill-down)
- CSV bulk edit
- Queue reordering
- Restoring played/skipped songs to Now Playing
- Setlist History search
- Superadmin and multi-performer screens
- Everything in [Nice-to-haves](#nice-to-haves)

## Nice-to-haves

Ideas that would make the app nicer to use, to consider after the MVP:

**Audience**

- Dark theme by default (venues are usually dark) and large tap targets
- Browse/filter by tag or decade
- Write-in requests for songs that aren't on the list, so the Performer can learn what people want to hear
- Per-device limit on the number of requests per show

**Performer**

- Stage mode for the Performer Queue: large high-contrast text, screen stays awake, a signal when a new request arrives, works well on a phone/tablet on a music stand
- Bulk-add songs to a setlist by tag/filter (e.g. every song tagged "Christmas")
- Library stats: how often each song was requested/played, and when and where it was last played (helps with pruning the library and avoiding repeats at the same venue)
- Estimated setlist length, based on song durations
- QR code generation for the jukebox URL from the dashboard
- A "hidden from audience / still learning" flag on library songs
