# Job Tracker

A local-first job application tracker for managing applications, documents, activity history, and analytics from a web browser.

The app runs locally on your machine, stores data in SQLite, and does not require a cloud account or external service.

This project was built by Ricardo Gonzalez.

For a plain-language walkthrough, use the in-app **Guide** section or read the [User Guide](USER_GUIDE.md).

## Features

- Track job applications with company, role, location, job URL, work mode, salary range, and current status.
- Support multiple application paths:
  - direct application
  - referral, including referrer details
  - headhunter/recruiter outreach, including contact details
- Attach and track documents used for each application, including resumes, cover letters, and portfolio/work samples.
- Store uploaded documents locally and retain their paths for later reference.
- Maintain a dated activity timeline for each application.
- Record activity types such as application submitted, follow-up sent, recruiter replies, Internal Contact Replied events, interviews, thank-you notes, offers, rejections, and abandoned applications.
- Edit and delete application activity.
- View a dashboard with recent activity, stale applications, and interviews.
- Use analytics to inspect application status, submission trends, document coverage, salary ranges, flow diagrams, and per-application timelines.
- Export private JSON backups for restore or a sanitized Markdown brief for privacy-conscious external analysis.
- Protect the local browser/API layer with a local unlock passphrase.

## Tech Stack

### Frontend

- HTML
- CSS
- Vanilla JavaScript
- Modular browser scripts under `js/`
- SVG-based charts rendered directly in the browser

There is no frontend build step and no package manager requirement.

### Backend

- Python standard library HTTP server
- SQLite
- JSON API endpoints under `/api/*`
- Local file handling for uploaded documents

The server is implemented in `server.py`.

### Persistence

- Main database: `data/job-tracker.sqlite`
- Uploaded documents: `data/documents/`
- Schema details: [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)

The app uses a hybrid SQLite model:

- application and activity records are stored as JSON in SQLite
- selected metadata fields are duplicated into SQLite columns for indexing and lookup
- uploaded documents are stored on disk and as SQLite BLOBs
- auth settings and sessions are stored in SQLite

## Getting Started

Requirements:

- Python 3
- SQLite support through Python's `sqlite3` module
- A modern browser

Most standard Python 3 installs include the `sqlite3` module. You can check with:

```zsh
python3 -c "import sqlite3; print(sqlite3.sqlite_version)"
```

The `sqlite3` command-line tool is optional, but useful if you want to inspect the database manually.

Start the app:

```zsh
python3 server.py
```

Then open:

```text
http://localhost:4173
```

On first run, the app creates the local SQLite database and asks you to set a local passphrase. It then enrolls a mandatory second factor: add the one-time TOTP secret to an authenticator app (the secret is shown only once). After that, every unlock requires both the passphrase and a current 6-digit code.

Stop the server with `Ctrl-C` in the terminal where it is running.

## Project Structure

```text
.
├── .gitignore              # Excludes private runtime data and local artifacts
├── app.js                  # Browser startup
├── index.html              # App shell and dialogs
├── styles.css              # UI styling
├── server.py               # Local HTTP server, API routes, SQLite persistence, auth
├── DATABASE_SCHEMA.md      # Database and API/storage details
├── LICENSE.md              # MIT License
├── SECURITY.md             # Local security policy
├── USER_GUIDE.md           # Plain-language instructions for using the app
├── js/
│   ├── analytics.js        # Analytics views and charts
│   ├── actions.js          # Dialog handling and mutations
│   ├── config.js           # Shared constants and client state
│   ├── models.js           # App data helpers
│   ├── navigation.js       # Dashboard drill-down navigation
│   ├── router.js           # URL/history state
│   ├── session.js          # Browser-side idle lock/session guard
│   ├── storage.js          # API client, import/export, uploads
│   └── views.js            # Main UI rendering
├── scripts/
│   ├── analytics_test.js   # Lifecycle and interview-timeline analytics checks
│   ├── flow_map_png_export_test.js # Flow-map PNG helper checks
│   ├── smoke_test.py       # Isolated startup/auth/API smoke test
│   └── interview_status_test.js # Interview lifecycle checks
└── data/                   # Private local runtime data; do not commit
```

## Data And Backups

The Data tab has two export options:

- **Export private backup** is the complete portable JSON backup for restore. It contains applications and activities and may include private notes, contact details, and document information.
- **Export sanitized brief** is a read-only Markdown file for reviewing your search yourself or with another analysis tool. It is built from an explicit allowlist of aggregate values and compact interview routes. It cannot be imported.

A full backup is shaped like:

```json
{
  "schemaVersion": 2,
  "exportedAt": "2026-06-16T00:00:00.000Z",
  "applications": [],
  "events": []
}
```

Importing JSON replaces the current local application and activity data. Older backups that contain a `tasks` array are accepted, but those task records are ignored.

Import/export does not include:

- uploaded document BLOBs
- local auth settings
- active sessions

The sanitized brief excludes names and contact details for people, raw notes and activity descriptions, document details, local paths, URLs, IDs, exact times, tasks, salary, and obsolete application fields. It retains only company names, job titles, date-only milestones, work mode, normalized stages, and application routes where needed for job-search analysis. A secondary privacy check stops the export if it detects obvious contact, URL, path, or phone-number patterns.

For a deeper explanation, see [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## Security And Privacy

This is designed as a personal local app, not a hosted multi-user service.

See [SECURITY.md](SECURITY.md) for the full local security policy.

Current protections:

- server binds to localhost
- application data routes require local unlock after setup
- passphrase is stored as a salted, memory-hard scrypt hash, never plaintext
- every unlock requires a second factor: a 6-digit TOTP code (RFC 6238)
- every privileged read/write is recorded in a tamper-evident, hash-chained audit ledger (`GET /api/audit`)
- sessions use an `HttpOnly` same-site cookie
- state-changing API routes reject cross-origin writes
- static file serving is allowlisted
- private files under `data/` are not served as static files
- runtime files under `data/` are permission-hardened for the current OS user on POSIX filesystems
- request and upload sizes are limited

All of this is implemented with the Python standard library; the project still has no third-party dependencies and no build step.

Important limitations:

- SQLite data is not encrypted at rest.
- Anyone with same-user filesystem access to the project folder can copy the database and uploaded documents.
- The app is not designed for public internet exposure.
- The local passphrase protects the browser/API layer, not the raw files on disk.
- Use FileVault, an encrypted volume/disk image, or a future SQLCipher/encrypted-database build if raw file confidentiality after device theft is part of your threat model.

Do not expose this server directly to the public internet. The app does not implement multi-user authorization, tenant isolation, hosted deployment hardening, HTTPS termination, managed secret rotation, or production-grade monitoring.

## Disclaimer

This software is provided as-is, without warranty of any kind. It is a personal local tool and is not intended for production, hosted, commercial, regulated, or multi-user use.

The author assumes no liability and is not responsible for data loss, security incidents, misuse, or damages arising from use of this software.

## Authorship And Third-Party Code

This project was built by Ricardo Gonzalez.

The CSS in this repository is project-specific app styling. It does not intentionally include copied third-party stylesheets, CSS frameworks, template code, or vendor CSS.

Before publishing or redistributing, review the repository contents and commit history to confirm no private data, generated files, third-party code, or unlicensed assets have been included.

## GitHub Publishing Notes

Do not commit runtime data.

Before publishing this project, make sure these files and folders are excluded:

```gitignore
data/
*.sqlite
*.sqlite-*
*.db
*.db-*
*.db-journal
*.db-wal
*.db-shm
*.backup*
.DS_Store
__pycache__/
*.pyc
.env
.env.*
```

The `data/` folder may contain:

- real application history
- notes and follow-up messages
- personal contacts
- salary information
- local auth hashes
- uploaded resumes and cover letters

For a clean public repository, start from source files only and let each user generate their own local `data/` directory on first run.

If private data is committed by mistake, deleting it in a later commit is not enough because Git preserves history. Treat any committed database, exported JSON backup, resume, cover letter, token, passphrase, or personal note as exposed.

This repository includes a `.gitignore` for local runtime data and generated files. Recommended repository hygiene before publishing:

- start from a clean folder that excludes `data/`
- do not commit local generated files such as `.DS_Store` or `__pycache__/`
- review the first commit with `git status` and `git diff --cached`
- enable GitHub secret scanning/push protection when available
- keep the repository private if it contains personal implementation notes you do not want reused

## Development Notes

There is no build step. Edit the HTML, CSS, Python, and JavaScript files directly, then refresh the browser.

Static assets are referenced directly from `index.html`. If the browser appears to keep an older version during development, perform a hard refresh.

The local server prints the SQLite database path on startup.

Run the isolated smoke test:

```zsh
python3 scripts/smoke_test.py
```

The smoke test starts a temporary localhost server with a temporary SQLite database and checks startup, auth setup, login/logout, and basic application CRUD. It does not touch your real `data/` folder.

## Limitations And Future Improvements

Potential future improvements:

- formal database migrations
- optional encrypted-at-rest storage
- document cleanup when deleting applications
- richer analytics export
- automated tests for the browser UI
- packaged desktop launcher

## License

This project is licensed under the [MIT License](LICENSE.md).

Copyright (c) 2026 Ricardo Gonzalez.
