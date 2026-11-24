# Song Library CSV Format

This document defines the CSV file format used to import songs into, and export songs from, the Song Library. See [jukebox_product_spec.md](jukebox_product_spec.md#song-library) for the feature requirements and [data_model.md](data_model.md#songs-the-song-library) for how songs are stored.

Import and export use the same format, so an exported file can be imported again.

## File Basics

- **Encoding:** UTF-8. A leading byte order mark (which Excel adds) is accepted.
- **Delimiter:** comma. Values containing commas, quotes, or line breaks are wrapped in double quotes, as standard CSV.
- **Header row:** required. Column names are matched case-insensitively, and column order doesn't matter.
- **Unknown columns** are ignored, and listed as a warning in the import results.
- **Size limit:** 5,000 rows.

## Columns

| Column | Required | Format | Notes |
|---|---|---|---|
| `title` | Yes | Text | |
| `artist` | Yes | Text | |
| `album` | No | Text | |
| `release_year` | No | Whole number, e.g. `1994` | |
| `key` | No | Text, e.g. `G` or `F#m` | |
| `duration_minutes` | No | Whole number, 0 or more | See [Duration](#duration) |
| `duration_seconds` | No | Whole number, 0-59 | See [Duration](#duration) |
| `tags` | No | List, separated by semicolons | See [Lists](#lists) |
| `needed_performers` | No | List, separated by semicolons | See [Lists](#lists) |
| `file_url` | No | Full `http://` or `https://` link | |
| `notes` | No | Text | May contain line breaks (in quotes) |

## Value Rules

### Text

- Leading and trailing spaces are trimmed.
- An empty value means "not provided" (stored as empty/null).

### Duration

Duration is split into two columns so it's easy to type in a spreadsheet. It's stored as total seconds in the database.

- **Import:** total = `duration_minutes` × 60 + `duration_seconds`.
    - Both empty -> no duration.
    - One provided, the other empty -> the empty one counts as 0.
    - `duration_seconds` must be 0-59, and the total must be greater than 0.
- **Export:** `duration_minutes` = total ÷ 60 (rounded down), `duration_seconds` = the remainder. Both are empty if the song has no duration.

### Lists

For `tags` and `needed_performers`:

- Items are separated by semicolons, e.g. `acoustic; 90s; crowd favorite`.
- Each item is trimmed, and empty items are dropped.
- Duplicate items are removed (ignoring case).
- Export writes items separated by `; `.

## Importing

For the MVP, import only **creates new songs**. It never changes or deletes existing ones.

1. **Validate every row.** If any row has an error, **nothing is imported**. The performer sees a list of errors with row numbers and can fix the file and try again. Errors include:
    - a missing `title` or `artist`
    - a value in the wrong format (e.g. `release_year` isn't a number, `duration_seconds` is 75, `file_url` isn't a link)
    - more than 5,000 rows
2. **Skip duplicates.** A row is a duplicate if a song with the same title and artist (ignoring case) is already in the library, or appears earlier in the same file. Duplicates are skipped, not treated as errors. This uses the same shared duplicate check as the library (see [data_model.md](data_model.md#rules-enforced-by-the-database)).
3. **Create the remaining songs** in a single transaction.
4. **Show the results:** how many songs were created, which rows were skipped as duplicates, and any unknown columns that were ignored.

## Exporting

- Includes every song in the library (deleted songs are left out).
- Sorted by artist, then title.
- Uses the columns above, in the order listed.
- File name: `jukebox-library-YYYY-MM-DD.csv`.

## Example

```csv
title,artist,album,release_year,key,duration_minutes,duration_seconds,tags,needed_performers,file_url,notes
Wonderwall,Oasis,(What's the Story) Morning Glory?,1995,F#m,4,18,90s; singalong,,https://example.com/charts/wonderwall.pdf,Capo 2
"Fly Me to the Moon",Frank Sinatra,It Might as Well Be Swing,1964,C,2,28,jazz; standards,piano; sax,,
Hallelujah,Leonard Cohen,Various Positions,1984,C,4,39,slow,,,"Cohen arrangement, not Buckley"
```

## Post-MVP: Bulk Editing

Bulk editing existing songs through CSV will add an `id` column to exports. On import, rows with an `id` update that song, and rows without one create a new song. The other columns stay the same.
