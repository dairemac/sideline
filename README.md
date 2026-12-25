# Sideline

An offline-first matchday app for managers and coaches of Gaelic football, hurling, camogie, ladies' football, soccer, rugby union and basketball teams. It opens with a fictional U12 squad so you can practise without entering children's details. It is not an official rules engine; check your local competition's format.

## Start coaching

Open [Sideline](https://dairemac.github.io/sideline/) or the [downloadable browser file](https://github.com/dairemac/sideline/raw/refs/heads/gh-pages/Sideline.html) in a recent desktop browser. For phone use, open the HTTPS site once online and wait for **Offline ready**. Use **Add to Home Screen** in Safari or **Install app** in Chrome. Try a reload in flight mode before travelling.

**Home** shows the selected squad, live games, next fixture and recent results. Open a line-up or resume a tracker from there. The Sideline logo returns to Home. The current page is named at the top and its section is highlighted in the navigation bar (at the bottom on phones). Reloading **Matchday** reopens the selected game.

1. Open the squad menu at the top right and choose **New squad**. Set a sport, jerseys and default game rules. Choose plain jerseys or 1–12 horizontal or vertical hoops in a second colour. Preview changes any time in **Squad settings**. The goalkeeper wears a contrasting plain jersey.
2. **Squad** is your full player list. Add players individually or **Paste names** (one per line). Add coaches under **Squad → Coaches**. Only use **Teams** if you field more than one side. Move players manually or preview **Balance teams**, which prioritises even numbers and goalkeepers, then average ratings (unrated players count as 2). Existing games keep their selections.
3. Use **Games → New game** for one team or all teams. Each fixture has its own opponent, players, clock and log. Choose a sport and adjust the format for your age group. You can turn off **Keep score** and still record participation and non-scoring stats.
4. In **Line-up → Manage**, mark availability. Drag a player to a jersey or an empty position, or tap two players to swap. On a phone use the grip to drag from the bench. **Auto-pick** considers preferred positions and fewer starts in the same sport. **Share** previews a printable starting team, bench and pre-match changes without notes or ratings.
5. In **Sub plan**, suggest equal time, choose fixed intervals or schedule individual changes. Projected minutes include the goalkeeper. Edit the plan at any time. If plans change, generate a new one based on time already played. A reminder is not a substitution: confirm, change or skip it in the app.
6. **Start game** to log sport-specific scores and stats, notes and substitutions. The clock survives a reload and stops at each period boundary. Start the next period manually. Tap the time to correct it, or **Undo last** before finishing. **Switch game** moves between simultaneous games without pausing them. Reminders are in-app, not lock-screen alerts.
7. **Finish & rate** locks the match log. Rate performances privately from 1 to 3 (3 is best); tap again to clear. **Games → Results** and **Stats** show completed games. For a game you didn't track live, use **Result & stats** instead of starting the clock.

### Sports and youth formats

Choose the squad's defaults in **Squad settings**, or change one fixture before play. All sports support 3–15 a side, 1–6 periods and 1–60 minutes per period. The pitch or court, positions, scoring controls and reports follow the game's sport.

| Sport | Starting format | Scoring |
| --- | --- | --- |
| Gaelic games | 12 a side, 2 × 15 minutes | Goals (1–5 points, default 3), points and optional two-pointers |
| Soccer | 11 a side, 2 × 45 minutes | Goals |
| Rugby (union) | 15 a side, 2 × 40 minutes | Try 5, conversion 2, penalty goal 3, drop goal 3, penalty try 7 |
| Basketball | 5 a side, 4 × 10 minutes | Free throws 1, two-pointers 2, three-pointers 3 |

### Entering a result without the live tracker

Open the fixture in **Matchday → Result & stats**. Enter the final score if keeping score, then expand **Player & team stats** for optional details. Choose **Team only (no player)** for extras not already credited to a player. Switch **Stats for** to each available player or match guest to enter individual counts, minutes and custom stats. For custom choices enter how many times each occurred; for a number in a range enter one value.

Starters count as appearances. For a substitute, tick **Played in this game** or enter minutes or stats. Leave unknown values blank. The scoring breakdown explains the result; it cannot exceed it and is never added to it. **Save result** finishes the fixture without creating a clock or event log. Use **Review → Edit result & stats** to add or correct details later. Games tracked live keep their original log and use separate score corrections.

### Names, numbers and team sheets

In **Settings & backups → Squad settings**, choose **First only**, **Surname only**, **First + surname** (default), **First + surname initial** or **First initial + surname**. This changes the names shown in the app and on shared sheets, not the names kept for editing and backups. The first word is the first name; remaining words stay together as the surname. Single names are unchanged.

**Fixed jersey numbers** is off by default. Starters are numbered by position, then substitutes in bench order. Enable it to assign individual numbers from 1 to 99, editable in **Squad → Players**. Numbers stay with the player once a game starts or its result is entered, even if the line-up or settings change.

Open **Matchday → Share** to preview the sheet. Choose **Download PDF** or, on devices that support sharing files, **Share PDF**. Print, save text and share or copy text are also available. PDFs are made on the device, even offline. Check the displayed names and planned changes before sharing. Sheets exclude unavailable players, private notes, ratings and stats.

### Reusing a starting line-up

Before play, open **Matchday → Line-up → Copy line-up**. The last completed game with starters is selected first. Choose any other game with a line-up for the same team, including a live game or another fixture. Check the preview and tap **Use line-up**.

This copies the starters, not the players on the pitch at full time. The formation is copied for the same size and sport, including between Gaelic games. Otherwise the new formation is kept, matching positions and retaining the goalkeeper where both sports use one. Only available players are picked. Guests stay with their original game. Your availability and sub plan are unchanged; the preview warns about conflicting substitutions.

### Adding players on matchday

Choose **Add player** in **Line-up** or **Match tracker**. Pick someone already on the list or enter a new player. **Add to bench** leaves the clock, players on the pitch and substitutions alone.

- **This game only** (default) keeps a guest in this game's record, including any playing time, scores and ratings. They appear on its team sheet but don't join the permanent player list or future games.
- **Add to squad** saves a regular player. If you field one side, they also join upcoming fixtures. With multiple sides, they are **Squad only** and can be picked for any side using **Manage**.
- **Add to [team name]** appears only if the squad has multiple teams. The player joins the squad, that team and its upcoming fixtures, not other live games.

### Displaying teams and editing games

Choose **Full screen** in **Matchday → Line-up** or **Squad → Teams**. On the pitch, use **Bench** to bring up substitutes, tap or drag to swap, and turn the phone sideways for a horizontal pitch. Tap **Exit full screen** or press Escape to return. Where the browser cannot hide its controls, the team fills the available window instead.

Use **Edit** beside a fixture or result in **Games**, or **Game options → Edit game** in Matchday. You can change the team, opponent, sport, date, start time, venue and competition. Reassigning the team keeps the existing players. Once play starts, the format and scoring rules are locked and sport changes are limited to compatible Gaelic games. Correcting a tracked final score updates the result without changing events, playing time, individual scores or ratings. To undo a correction, choose **Use logged score** and save.

### Player and custom stats

Open **Player stats** from Home, select a player in the Stats table or use the chart button in **Squad → Players**. Choose the player, team and sport to review appearances, starts, time, scores, private ratings and the game-by-game breakdown. Unrated games do not count towards the average. Time totals include only recorded minutes. Missing values appear as a dash or **Not tracked**. Team totals include guests and unassigned stats, and use the official score even when some scorers are unknown.

In **Stats → Custom stats → New stat**, give the stat a name and choose **Player** (an on-pitch player when tracking live, a participant for a manual result) or **Team only** (no player). Choose a tally, a list of allowed values such as `Won, Lost, Contested`, or a whole-number range such as 1–5. These definitions belong to the current squad.

Use **Match tracker → Custom stats** during play, even in no-score games. Each entry is timestamped and can be undone with **Undo last**. Match review and team reports show totals, choice counts or numeric averages. Player reports include only entries for that player. Archiving stops new entries without erasing the history. Once recorded, a stat's attribution and value type are fixed, and edits must still allow all recorded values. Custom stats never affect the scoreboard or appear on shared team sheets.

## Data and backups

No account, analytics or remote database is used. Data is in this browser profile's local storage, not on the hosting server or in the HTML file. Coach entries are roster information, not logins. Use one editing tab at a time. If a save fails, download a backup before closing the app.

Use a locked device, initials where possible and no sensitive notes. Browser storage is **not encrypted by the app** and is shared by sites on the same origin, including other projects on the same GitHub Pages hostname. For real squads use a trusted, dedicated origin and follow your club's safeguarding and data-protection policies. Only share sheets with authorised recipients.

**Settings & backups → Download backup** exports all squads, ratings, notes and custom stats as plain JSON. Keep this file private. Restore validates the file and asks before replacing all local data. Back up before switching browsers, installing on a new device, clearing site data or moving a standalone HTML file. File-mode storage varies by browser and file location. Private browsing, eviction or deleting the app can lose records.

### Updating Sideline

The hosted app checks for updates online. You can also use **Settings & backups → Check for updates**. Finish any edits and choose **Reload update** when ready. An open match is never forcibly reloaded. Its running clock, squads and saved results stay on the device.

If you still see the original screen without **Home**, open [Sideline Home](https://dairemac.github.io/sideline/?update=3#home) online in the same browser, wait a few seconds and refresh. If installed, open the app online, then close and reopen it. **Do not clear site data** to update. A downloaded `Sideline.html` cannot update itself: make a backup first, then download the new file and restore if needed.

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

The installable app is `dist/`. Serve it over HTTPS or localhost, not `file://`. Its service worker fetches a fresh copy of all build assets before activating, without waiting for all tabs to close. It retains the previous build's cached assets for open tabs that may still need the PDF module. The separate `portable/Sideline.html` embeds the app, fonts and licence notices and can be opened without a server. It is not an installer.

For Pages, publish just the contents of `dist/`, a `.nojekyll` marker and the optional standalone `Sideline.html` on the `gh-pages` branch. Select **Settings → Pages → Deploy from a branch → gh-pages → / (root)** if the account plan supports private repositories. The site can be public even though the repository stays private. Never publish a workspace backup.

## Path to Android, iOS and shared coaching

The current release is a browser app, not a native store build. The match model, clock, rotation planner, ratings and stats are TypeScript modules without a DOM dependency. The React app accepts an asynchronous `WorkspaceRepository`; browser storage, offline registration and export integrations are in `src/browser.ts`.

1. **Mobile shell:** package the same `dist/` with Capacitor for Android and iOS. Use bundled assets instead of a service worker inside the shell. Replace browser file/share/print calls with platform adapters, handle the Android back button and recheck safe areas, accessibility and drag/tap controls on real devices.
2. **Durable local data:** implement the repository with transactional SQLite and platform-protected keys. Offer explicit import of versioned JSON through `parseBackup`; web and native storage do not automatically follow each other. Test upgrades, interrupted writes and a suspended match before store release. The clock stores time transitions, not timer ticks. Reconcile it on resume; schedule optional local reminders without children's names and cancel them on pauses, changes or full time.
3. **Optional hosted access:** introduce authenticated coach accounts and server-enforced squad membership and roles. Preserve offline use with a local write queue, stable event IDs and revision checks. Resolve conflicting line-ups explicitly and use a single designated live clock per game. Keep private ratings and notes separate from shareable team sheets. Define retention, deletion and export controls before collecting any children's data on a server.
