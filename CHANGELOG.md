# Lift Log changelog

Current version: **1.10.2**. Settings > Data and backup shows the version your phone is running.
If it doesn't match, close the app fully and open it again while online.

How numbers work: 1.x = new features or fixes. The "Files" line says what to upload to GitHub.
"Script" says whether the Google Apps Script needs re-pasting (keep your own TOKEN) and a new deployment version.

## 1.10.2 (Dec 15, 2026): Big 3 records
- Personal records on the Lifts tab now show only the **big 3: bench, squat and deadlift**, plus their **total** once all three have a set.
- Any exercise named with "bench", "squat" or "deadlift" counts, so "Bench press" and "Barbell back squat" both work. Variations are left out: incline, decline, dumbbell, close-grip and machine bench; front, goblet, split, hack and box squats; Romanian, stiff-leg, trap bar and deficit deadlifts.
- Each lift shows its estimated 1-rep max, the set it came from (for example 8 × 185 lb), and your heaviest weight. Lifts with no sets yet show a dash.
- Files: app.js, index.html, sw.js, CHANGELOG.md (sw.js changed, so you will see the "App updated" banner)
- Script: no change

## 1.10.1 (Dec 15, 2026): Add runs from the sheet
- **You can type runs straight into the sheet's Runs tab**, and the app picks them up. Fill in **Date**, **Distance (mi)** and **Time** (like 32:30 or 1:05:00). **Type** and **Avg HR** are optional, and a missing or unknown type becomes "Other". The script fills in the pace and hidden columns for you.
- The app checks the sheet when it opens, when it comes back online, and when you open the Runs tab (at most once a minute).
- If a typed row is missing something or can't be read, the Runs tab tells you how many rows were skipped. Fix the row and it's picked up next time.
- The Time and Pace columns are now plain text, so Sheets no longer turns 32:30 into a clock time. Times it already converted are read correctly.
- A run you delete on the phone stays deleted, even though it's still in the sheet. **Restore from sheet** brings everything back, including those.
- Only new rows come into the app. Editing or deleting a run in the sheet doesn't change the app's copy.
- Files: app.js, sw.js, apps-script.gs, CHANGELOG.md, README.md, SETUP.md (sw.js changed, so you will see the "App updated" banner)
- Script: **new script**. Re-paste apps-script.gs (keep your own TOKEN line), then Deploy > Manage deployments > pencil > Version: New version > Deploy.

## 1.10.0 (Dec 15, 2026): Runs in Google Sheets
- **Runs now save to your Google Sheet**, on a new **Runs** tab (Date, Type, Distance, Time, Pace, Avg HR). Each run is sent as soon as you tap Save run. If you're offline, it goes the next time you open the app or get back online.
- Runs you logged before this update are sent automatically the first time the app opens with the new script.
- **Restore from sheet** (Settings > Data and backup) now brings back runs as well as sets.
- Deleting a run on the phone doesn't remove it from the sheet, and the app tells you so.
- **Run time fills in as you type:** type digits only, and the colons appear (3230 → 32:30, 13230 → 1:32:30).
- Data and backup counts runs, and shows how many sets and runs aren't in the sheet yet.
- With the old script still deployed, runs stay on the phone and the Runs tab says the script needs updating. Nothing is lost.
- Files: app.js, index.html, sw.js, apps-script.gs, CHANGELOG.md, README.md, SETUP.md (sw.js changed, so you will see the "App updated" banner)
- Script: **new script**. Re-paste apps-script.gs (keep your own TOKEN line), then Deploy > Manage deployments > pencil > Version: New version > Deploy. Your web app URL stays the same.

## 1.9.0 (Dec 15, 2026): Home screen, runs, weight and summary
- New **bottom tab bar**: Home, Lifts, Runs, Weight, Summary and Settings. The old Today and History tabs are gone: Today became the workout screen, and History moved into Lifts. You can link straight to a tab, for example `#runs`.
- **Home** shows the next day of your 4-day lift cycle (Chest, Back, Shoulders, Legs to start), with chips to pick a different day and a big **Start workout** button. Below that are this week's numbers (streak, lift days, run miles, average weight, runs, volume) and **Log run** / **Log weight** buttons.
- **Workout screen:** Start workout opens the timer and your sets full screen, with no tabs. **Pause workout** stops the clock and brings the tabs back, with a **Resume** bar pinned above them. **Finish** (tap twice) replaces End workout and shows the summary, and **Done** takes you Home. You can switch the cycle day on the workout screen. Supersets, bodyweight, Last time and sheet sync work as before.
- **Lifts:** weekly volume bars for the last 8 weeks, personal records per exercise (estimated 1-rep max and heaviest weight, tagged "New" for 7 days), and your past sessions, which now show the cycle day and workout length.
- **Runs:** log date, type (Easy, Long, Intervals, Tempo, Ruck, 2-mile test, Other), distance, time and average heart rate. Pace and heart-rate zone are worked out for you. Also: 2-mile progress (latest, best and target, with a chart), weekly mileage for the last 10 weeks, and run history.
- **Weight:** one weigh-in per day with an optional body fat %. Shows your 7-day average, change per week, distance to your goal, and a 60-day chart. Warns you if you're losing more than 1% of body weight a week. Weigh-ins with body fat % show fat and lean mass and how they've changed.
- **Summary:** a weekly card you can page back through (lift days, volume, sets, run miles, runs, weight change), current and longest streak, cycles done, and an 18-week training calendar.
- **Settings > Units and training:** the lb/kg switch moved here from the workout screen. Also max heart rate, goal weight, 2-mile target, names for your 4 cycle days, and Delete all runs / Delete all weigh-ins.
- Backup files now also hold runs, weigh-ins, workout days and training settings. Importing adds anything new and never overwrites what's on the phone. Older backup files still import.
- The share card and text use the cycle day ("Back done").
- Fixed: on some phones, text boxes and buttons inside the Settings panels were slightly wider than the screen.
- Offline support now installs even if one file is missing from the site.
- Your existing workouts, sheet connection, name and color carry over. The Google Sheet still gets lift sets only, and runs and weigh-ins stay on the phone.
- Files: app.js, index.html, sw.js, CHANGELOG.md, README.md (sw.js changed, so you will see the "App updated" banner)
- Script: no change

## 1.8.1 (Nov 18, 2026): Settings tab, color wheel, supersets
- New **Settings** tab. Personalize, Privacy and security, Google Sheets sync, Data and backup and the CSV export moved there. History now shows only your past workouts. (Older entries below that say "History" for these panels mean Settings now.)
- **Color wheel:** tap the rainbow circle in Personalize (or on the welcome screen) to pick any color by dragging on a wheel, with a brightness slider and a hex box. Arrow keys work too. Colors are automatically darkened or lightened when needed so text stays readable in light and dark mode. The welcome screen and share card use your color.
- **Supersets:** tap **Superset** on an exercise and pick its partner. They become one block that shows sets in rounds (round 1 of each exercise, then round 2), with one **+** to add a round for all of them. A third exercise can join, **Unlink** splits them, and the Bodyweight toggle works for each exercise inside. A superset lasts for the day it was made. History marks superset exercises, and backups keep the link. (Google Sheets still gets one row per set, with no superset marker.)
- Files: app.js, index.html, sw.js, view.html, SETUP.md, CHANGELOG.md (sw.js changed, so you will see the "App updated" banner)
- Script: no change

## 1.8 (Nov 18, 2026): Welcome screen
- A full-screen welcome appears every time the app opens, for new and returning users alike. Flowing animated colors (they follow your accent color), a floating barbell and a shimmering title.
- Shows your name, how many workouts you have logged and the last one. If a workout is running it says so and the button becomes "Back to workout".
- One tap, Enter, Space or Escape gets you in. First-time users go on to the setup guide.
- Animation turns off if your phone's "reduce motion" setting is on. Works in portrait and landscape.
- Files: app.js, index.html, sw.js, CHANGELOG.md (sw.js changed, so you will see the "App updated" banner)
- Script: no change

## 1.7 (Nov 18, 2026): View your workouts on a computer
- New page `view.html`: drop your backup file on it and see totals, volume per workout day, progress charts per exercise, a searchable list of every set, a lb/kg toggle and CSV download.
- It runs only in the computer's browser and can't make network requests. Nothing is uploaded or collected.
- History > Data and backup has **Send to my computer** (shares the backup file) and **Copy viewer link**.
- CSV exports now defuse text that starts with = + - @ so it can't run as a formula in Excel or Sheets.
- Files: app.js, index.html, sw.js, view.html, view.js, CHANGELOG.md (new files: view.html and view.js. sw.js changed, so you will see the "App updated" banner)
- Script: no change

## 1.6 (Nov 18, 2026): Phone-friendly setup
- Google's script editor isn't available in the phone apps, so on a phone or tablet the guide now has two steps: do the Google part on a computer, then paste the URL on the phone.
- "Send the script to my computer" shares (or copies) the script with your token inside, so you can email or message it to yourself.
- "I'm on a computer right now" switches back to the full 5-step guide.
- Setting up on a computer connects that computer only, and the guide says so.
- Files: app.js, index.html, sw.js, CHANGELOG.md (sw.js changed, so you will see the "App updated" banner)
- Script: no change

## 1.5 (Nov 18, 2026): Setup guide, name and color, privacy panel
- First launch shows a welcome screen and a 5-step guide to connect Google Sheets. It is optional and can be skipped. Reopen it any time from History > Google Sheets sync > Step-by-step setup guide.
- The app makes your secret token for you and builds the script with it already inside. Copy script button, a Test and connect check, and plain-language error messages. No editing code.
- Personalize: your name (greeting at the top) and an accent color. The share card uses your color.
- Privacy and security panel in History explains where your data lives and the one limit (no passcode in the app).
- Existing users with history are not interrupted by the welcome screen.
- Files: app.js, index.html, sw.js, CHANGELOG.md, SETUP.md (sw.js changed, so you will see the "App updated" banner)
- Script: no change needed (apps-script.gs unchanged; the guide embeds a copy)

## 1.4 (Nov 18, 2026): Bodyweight exercises
- Bodyweight toggle on each exercise. The weight column becomes "Added" (vest, belt, dumbbell).
- Bodyweight work with no added weight shows total reps instead of volume.
- Sets display as "10 × BW" or "6 × BW + 25 lb". Backups keep the setting.
- History refreshes when you open it. App version shown in History > Data and backup. "App updated" banner.
- Files: app.js, index.html, sw.js, CHANGELOG.md, SETUP.md
- Script: no change

## 1.3: Secure and reliable storage
- Backup copy of your history, recovery of damaged data, saves are verified, persistent-storage request.
- Backup file export/import, restore from your sheet, locked-down security policy.
- Script hardened (token required, validation, duplicate protection).
- Files: all app files
- Script: new script (this is where the TOKEN requirement started)

## 1.2: Last time and Share
- "Last time" numbers under each exercise.
- Share button on the workout summary (image card).
- Files: app.js, index.html

## 1.1: Readable sheet and delete history
- Each workout gets its own banner row in the Google Sheet.
- Delete history on this device only (the sheet is never touched).
- Files: app.js, index.html
- Script: new script

## 1.0: First standalone app
- Lift logging with timer, per-set rows, "+" add set, local storage, volume after End workout.
- Installable on your home screen, works offline, syncs to Google Sheets.
