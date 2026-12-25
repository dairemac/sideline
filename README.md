# Sideline

An offline-first matchday app for managers and coaches of Gaelic football, hurling, camogie and ladies' football teams. It opens with a fictional U12 squad so you can practise without entering children's details. It is not an official rules engine; check your local competition's format.

## Start coaching

Open the [downloadable browser file](https://github.com/dairemac/sideline/raw/refs/heads/gh-pages/Sideline.html) in a recent desktop browser, or use the hosted app when Pages is enabled. For phone use, open the HTTPS site once online and wait for **Offline ready**. Use **Add to Home Screen** in Safari or **Install app** in Chrome. Try a reload in flight mode before travelling.

1. Open the squad menu at the top right and choose **New squad**. Set a sport, jersey colour and default game rules. Add players individually or use **Paste names** (one per line). Add coaches under **Squad → Coaches**.
2. Keep the single team or create more under **Teams**. Assign a lead coach and move players manually, or preview **Balance teams**. It prioritises even numbers and goalkeepers, then uses average match ratings (unrated players count as 2). Existing games retain their match squads.
3. Use **Games → New game** for one team or all teams. Each fixture has its own opponent, squad, clock and log. Choose 3–15 a side, 1–6 periods, minutes, goal value, optional two-pointers or no scorekeeping.
4. In **Line-up → Manage**, mark availability. Drag a player to a jersey or an empty position, or tap two players to swap. On a phone use the grip to drag from the bench. **Auto-pick** considers preferred positions and fewer starts in the same sport. **Share** previews a printable starting team, bench and pre-match changes without notes or ratings.
5. In **Sub plan**, suggest equal time, choose fixed intervals or schedule individual changes. Projected minutes include the goalkeeper. Edit the plan at any time. If plans change, generate a new one based on time already played. A reminder is not a substitution: confirm, change or skip it in the app.
6. **Start game** to log scores, wides, saves, tackles, notes and substitutions. The clock survives a reload and stops at each period boundary. Start the next period manually. Tap the time to correct it, or **Undo last** before finishing. **Switch game** moves between simultaneous games without pausing them. Reminders are in-app, not lock-screen alerts.
7. **Finish & rate** locks the match log. Rate performances privately from 1 to 3 (3 is best); tap again to clear. **Games → Results** and **Stats** show completed games. For a game not tracked live, choose **Game options → Enter result**. Starters count as appearances, but no playing time or individual scores are invented.

## Data and backups

No account, analytics or remote database is used. Data is in this browser profile's local storage, not on the hosting server or in the HTML file. Coach entries are roster information, not logins. Use one editing tab at a time. If a save fails, download a backup before closing the app.

Use a locked device, initials where possible and no sensitive notes. Browser storage is **not encrypted by the app** and is shared by sites on the same origin, including other projects on the same GitHub Pages hostname. For real squads use a trusted, dedicated origin and follow your club's safeguarding and data-protection policies. Only share sheets with authorised recipients.

**Settings & backups → Download backup** exports all squads, ratings and notes as plain JSON. Keep this file private. Restore validates the file and asks before replacing all local data. Back up before switching browsers, installing on a new device, clearing site data or moving a standalone HTML file. File-mode storage varies by browser and file location. Private browsing, eviction or deleting the app can lose records.

## Development and publishing

Use Node.js 22.18+ and npm. All fonts and icons are bundled locally.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
npm run build:portable
```

`npm run test:browser` builds both versions and exercises them in Chrome and Playwright WebKit, including a touch viewport, offline reloads and backup restore. Use an installed Google Chrome and run `npx playwright install --with-deps webkit` for WebKit. To run only Chrome, use `npm run test:browser -- --project=chrome`.

The installable app is `dist/`. Serve it over HTTPS or localhost, not `file://`. Its service worker precaches only the build assets and replaces the old cache after all tabs using it close. The separate `portable/Sideline.html` embeds the app, fonts and licence notices and can be opened without a server. It is not an installer.

For Pages, publish just the contents of `dist/`, a `.nojekyll` marker and the optional standalone `Sideline.html` on the `gh-pages` branch. Select **Settings → Pages → Deploy from a branch → gh-pages → / (root)** if the account plan supports private repositories. The site can be public even though the repository stays private. Never publish a workspace backup.

## Path to Android, iOS and shared coaching

The current release is a browser app, not a native store build. The match model, clock, rotation planner, ratings and stats are TypeScript modules without a DOM dependency. The React app accepts an asynchronous `WorkspaceRepository`; browser storage, offline registration and export integrations are in `src/browser.ts`.

1. **Mobile shell:** package the same `dist/` with Capacitor for Android and iOS. Use bundled assets instead of a service worker inside the shell. Replace browser file/share/print calls with platform adapters, handle the Android back button and recheck safe areas, accessibility and drag/tap controls on real devices.
2. **Durable local data:** implement the repository with transactional SQLite and platform-protected keys. Offer explicit import of versioned JSON through `parseBackup`; web and native storage do not automatically follow each other. Test upgrades, interrupted writes and a suspended match before store release. The clock stores time transitions, not timer ticks. Reconcile it on resume; schedule optional local reminders without children's names and cancel them on pauses, changes or full time.
3. **Optional hosted access:** introduce authenticated coach accounts and server-enforced squad membership and roles. Preserve offline use with a local write queue, stable event IDs and revision checks. Resolve conflicting line-ups explicitly and use a single designated live clock per game. Keep private ratings and notes separate from shareable team sheets. Define retention, deletion and export controls before collecting any children's data on a server.
