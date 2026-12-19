# Later

Things we agreed to build after the first working version.

- [ ] **Save to email + sync across devices.** "Save to my email" popup, 6-digit code, list stored in a database (Supabase: auth + Postgres).
- [ ] **Combine lists on first sync.** If the browser and the account both have goals, merge them instead of overwriting.
- [ ] **Envelope + wax seal animation.** Plays when saving to email.
- [ ] **Mid-year reminder email.** Email the list in June (scheduled job + an email service like Resend).
- [ ] **Sign out / delete my data.** Needed once emails are stored.
- [ ] **Hosting.** Skipped for now: the app is shared as a download from GitHub Releases. Deploy on Vercel later if a web version is wanted.
- [ ] **Optional polish:** paper tilts slightly toward the cursor.

## Desktop app download (when the site goes live)
- Host the .dmg somewhere built for big files (a GitHub release), not in the site itself: it's ~130 MB and Vercel won't serve files that size well. Then set `VITE_MAC_DOWNLOAD_URL` to that link and stop copying the .dmg into `public/download/`.
- Sign and notarize with an Apple Developer ID ($99/year) so people don't hit the "can't verify the developer" prompt.
- Build a universal app (Apple chips and Intel) or a separate Intel download; today it's Apple chips only.
- Auto-update, so people who downloaded it get new versions.
