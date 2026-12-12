# Changelog

This file tracks notable user-facing, security, documentation, and maintenance changes to Job Tracker.

This project tracks changes by date because the public `main` branch is the active version of the app.

Version labels are human-readable project milestones. GitHub releases or tags are optional.

## 2026-12-12

### Changed

- Correct **Advanced to initial screening** so it cumulatively counts every application with a recorded, non-cancelled interview, including processes later rejected or abandoned.
- Add lifecycle-based Analytics panels for current pipeline inventory, aging, source effectiveness, and stage timing.
- Add Application timeline sorting and an Interview timeline that shows application, interview, and recorded rejection or abandonment dates.
- Add an **Interview timeline** map option with full-name and Company-alias modes, local PNG export, and process-duration labels.
- Set the public app's rolling idle-lock timeout to 24 hours.

## 2026-12-10

### Added

- Add a local-only **Download PNG** action for the one-page Flow map. The exported image matches the current company-name or alias setting and never uploads tracker data.

## 2026-11-09

### Changed

- Mark scheduled interviews completed automatically on the following local calendar day without creating a duplicate activity. Interviews may be rescheduled or cancelled before their planned date; once complete, their activity type and dates are locked while notes remain editable. Linked cancellations are excluded from completion counts and the Flow map.

## 2026-09-05

### Changed

- Synchronize the stored application stage from terminal activity history on save, edit, delete, import, and startup repair, so application lists, analytics, Flow maps, and private backups agree.
- Remove active Next Actions and follow-up reminder management while keeping genuine `Follow-up sent` activities available in history.
- Remove unused application fit, excitement, and obsolete source fields; application path is the sole application-route field.
- Replace the earlier analysis JSON with an allowlisted, non-importable `Export sanitized brief` Markdown file for external job-search analysis.
- Add schema version 2 for private backups. Older backups with task, fit, excitement, or source values remain importable; obsolete values are ignored.

### Privacy

- Ensure sanitized briefs omit contacts, notes, document details, URLs, local paths, IDs, exact times, tasks, salary, and free-form activity details, with a second guard that blocks obvious private-data patterns.

## 2026-08-18

### Changed

- Hide the redundant always-one count from individual interview boxes, while retaining counts on shared Flow-map stages.
- Increase compact and detailed Flow-map typography so stage labels and company aliases remain legible as routes grow.
- Turn changes to an existing interview date into explicit reschedule entries, preserving the prior and new dates in the application timeline without adding a second interview round to the Flow map.
- Add an in-app Guide and shareable plain-language User Guide covering applications, activities, interviews, next actions, analytics, backups, and privacy.
- Expand the Guide with a complete activity reference, stage and date rules, analytics definitions, sharing guidance, and troubleshooting.

### Privacy

- Remove built-in sample application data, including seeded company, referral, document, and follow-up details.

## 2026-08-06

### Added

- Added a Flow-map privacy option that replaces company and role details with consistent aliases (`Company A` through `Company Z`, then `Company AA`, `Company AB`, and so on) for safer public sharing.

### Changed

- Kept the first two interview rounds as branching map steps, then align each application's third and later interview rounds exactly with that application's Interview 2 box.
- Keep rejected interview routes in the upper interview lane and abandoned or withdrawn routes in the lower lane, with clear outer margins and active routes in the middle.
- Route direct Submitted-to-Rejected and Submitted-to-Abandoned paths as single outer arcs along the map’s top and bottom edges, reserving an interior lane for interviews as the pipeline grows.
- Adapt the one-page Flow map to the screen and visible interview-route density: roomy screens with a small pipeline use larger boxes and type, while denser or narrower views automatically compact.
- Increase the visual weight of active Flow ribbons, making Submitted-to-In progress and interview-to-interview paths easier to follow.
- Sort rejected interview routes from the fewest interview rounds to the most, preventing longer routes from crossing shorter rejected routes.
- Keep the public build’s four-hour session idle timeout under smoke-test coverage, so a longer private runtime setting cannot be committed accidentally.

## 2026-07-28

### Changed

- Made the full Flow map open in a share-ready one-page layout by default: it scales to the available page width, spreads entry and outcome nodes across the full height, and keeps active interview routes centered, eliminating horizontal scrolling for normal flow maps.
- Added a layout switcher so the previous wide, scrollable detailed map remains available for close route-by-route review.

## 2026-07-22

### Changed

- Relicensed Job Tracker under the MIT License, allowing use, modification, distribution, sublicensing, and commercial use under the license terms.
- Kept the Applications search field focused while filtering, so it no longer requires a click after each character.
- Expanded the Analytics Flow chart from a path-to-outcome summary into a recorded lifecycle view, including interview scheduled, interview completed, offer received, and accepted/rejected/abandoned outcomes.
- Added the `Offer accepted` activity and `Accepted` stage so accepted offers are represented in applications, timelines, and analytics.
- Split interview scheduled from interview completed in analytics so scheduling an interview no longer inflates the Interviewed total.
- Let Flow use its full panel width while retaining the original Analytics pane layout, and allow any number of interview-scheduled or interview-completed activities for an application.
- Show each recorded interview in Flow as a numbered progression step, rather than folding multiple interview rounds into a single aggregate node.
- Reworked Flow into an application-route map: distinct paths branch from Submitted, interview rounds are numbered, and hover details identify the applications represented by each band.
- Use compact route rows in Application timelines, keep the embedded Flow map compact, and provide a focused detailed-map view for exploring the full Flow without other analytics panes.
- Show a compact count in each Flow-map node, increase spacing in the detailed map, and show event dates below Application timeline route bubbles.
- Separate the date an interview is scheduled from its planned date and use the planned date in Application timelines.
- Reserve visible whitespace between Flow-map ribbons at every node so separate routes no longer visually merge.

## 2026-06-24

### Changed

- Improved Analytics application timelines so rows sort by meaningful application activity, dense activity labels use spaced readable lanes, and labels wrap instead of truncating.
- Hid non-action timeline noise, including follow-up unavailable markers, closed-application future next actions, and past-due open next actions.

## 2026-06-20

### Security

- Merged a zero-trust hardening PR that upgraded the local unlock layer and called out the remaining raw SQLite file-access threat model.
- Replaced PBKDF2 passphrase hashing with memory-hard scrypt (`N=2^15, r=8, p=1`) to raise the cost of offline brute force on GPUs/ASICs.
- Added mandatory TOTP two-factor authentication (RFC 6238). The unlock screen now requires a 6-digit authenticator code in addition to the passphrase. The TOTP secret is enrolled once at setup.
- Added a tamper-evident, hash-chained audit ledger recording every privileged read, write, delete, import, and upload, with chain verification exposed at `GET /api/audit`.
- Added owner-only permissions for local runtime data as a follow-up to that PR: `data/`, `data/documents/`, SQLite files, sidecars, and uploaded documents now use private POSIX permissions where supported. This reduces accidental exposure to other local users while clarifying that same-user disk access still requires FileVault, encrypted volumes, or future SQLCipher support for raw-file protection.

### Changed

- The unlock screen now collects a 6-digit authentication code; first-run setup shows a one-time 2FA enrollment step.
- All new controls use the Python standard library only, preserving the project's zero-dependency, no-build posture.

## 2026-06-18

### Added

- Added a browser-side session guard that automatically shows the unlock screen before an expired local session causes a save or activity update to fail.
- Added an Internal Contact Replied activity type for referral/internal stakeholder responses.

### Changed

- Standardized activity display labels so views prefer canonical labels over stored/raw event titles.
- Sorted the Applications view by the latest meaningful user-added activity while ignoring Next Action menu completion/unavailable events.
- Aligned the Add Activity dialog controls so the activity type and date fields render as a cleaner, consistent row.

## 2026-06-17

### Added

- Added this changelog so future changes can be tracked outside the README.

## 0.1.0 - 2026-06-16

Initial public/source-available snapshot.

### Added

- Local-first job application tracker that runs in a browser.
- Python standard library HTTP server with SQLite persistence.
- Local unlock flow using a passphrase and session cookie.
- Application records with company, role, location, job URL, salary range, application path, work mode, and status.
- Support for direct applications, referrals, and headhunter/recruiter outreach.
- Local document upload and tracking for resumes, cover letters, and work samples.
- Dated activity timeline for each application.
- Activity editing and deletion.
- Duplicate activity warning before saving repeated activity.
- Follow-up and next-action tracking.
- Follow-up completion with contact method and message/notes.
- Follow-up unavailable state for applications without contact information.
- Dashboard with recent activity, stale applications, and next actions.
- Analytics for status totals, submissions by week, age metrics, document coverage, salary ranges, flow diagrams, and application timelines.
- JSON import/export for portable backups.
- Database schema documentation.
- Security documentation for local-only use.
- Smoke test script for startup, auth, session, and basic API checks.

### Changed

- Refactored browser JavaScript into modules under `js/`.
- Removed sample/demo data seeding from the public copy so each user starts with an empty local database.
- Simplified the public folder to exclude private runtime data, uploaded documents, SQLite databases, backups, and generated files.

### Security

- Added localhost-only API protection with passphrase setup/login.
- Added salted PBKDF2 passphrase hashing.
- Added `HttpOnly` same-site session cookie handling.
- Added origin checks for state-changing API requests.
- Added static-file allowlisting so private runtime data is not served directly.
- Added request and upload size limits.
