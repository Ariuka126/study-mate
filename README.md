# Study Mate

My 2027 study planner for iPhone and computer. It asks about homework after
school, plans the evening around naps, chores and dinner, and never plans
anything after bedtime.

Plain HTML, CSS and JavaScript. No frameworks and no build step.

## What each file does

| File | What it is |
| --- | --- |
| `index.html` | The page itself, the menu, and the lines that let the iPhone install it full-screen. |
| `css/styles.css` | All colours, fonts and spacing, for phone and computer. Colours are at the top. |
| `js/data.js` | **The only file that saves data.** Everything goes into the browser's localStorage. |
| `js/planner.js` | The rules for tonight's plan, old mistakes, sleep and streaks. |
| `js/calendar.js` | Makes the calendar file (.ics) for alerts that ring when the app is closed. |
| `js/quick-add.js` | Understands "literature essay friday" and "уран зохиол дүгнэлт маргааш". |
| `js/pomodoro.js` | The focus timer rules. |
| `js/sky.js` | Draws the steppe, the ger and your stars. |
| `js/app.js` | Shared parts, and the Homework, Timetable, Tests and Timer screens. |
| `js/plan.js` | The long-term plan, pasted in as text. |
| `js/report.js` | The weekly report: the long list, the crossing-off line, the sparks and the sound. |
| `js/today.js`, `js/week.js`, `js/progress.js` | The Today screen, the week planner, and Scores, Habits and More. |
| `sw.js` | Keeps a copy of the app for offline use. **Change `VERSION` in it every time you change the app**, or phones keep the old one. |
| `tests/` | Checks you can run on a computer (see below). |
| `manifest.webmanifest`, `icons/`, `fonts/` | The app's name, icon and fonts. |

Run all the checks:
```
for t in tests/*.test.js; do TZ=Asia/Ulaanbaatar node $t; done
```

## How tonight's plan is made

1. Homework that is late or due by tomorrow, Mongolian subjects first
2. Revision for a test in the next 2 days
3. Homework due in the next 3 days
4. Tests this week, old mistakes, then practice in the weakest subject

If you open the app late, it plans again from what is left of the evening.

## Run it on your Linux computer

1. Open the **Terminal** app.
2. Go into the project folder (change the path if you saved it somewhere else):
   ```
   cd ~/study-mate
   ```
3. Start a tiny web server (Python is already on CachyOS):
   ```
   python -m http.server 8000
   ```
4. Open your browser and go to `http://localhost:8000`.
5. To stop the server, click the Terminal window and press `Ctrl` + `C`.

## Open it on your iPhone

The app is published with GitHub Pages at:
**https://ariuka126.github.io/study-mate/**

1. Open that link in **Safari** (it must be Safari).
2. Tap the **Share** button (the square with an arrow pointing up).
3. Scroll down and tap **Add to Home Screen**, then **Add**.
4. Open Study Mate from your home screen. It fills the whole screen like a real app.

## Where your data lives, and why to back it up

Everything you type is saved on your phone in **localStorage**: a small
notebook the browser keeps for each website. iOS can clear it (when the phone
is low on space, if you clear Safari's website data, or if you delete the app
from the home screen). So once a week, open **More**, tap
**Export or import**, then **Export backup**, and choose **Save to Files**.
To get your data back, tap **Import backup** and pick that file.

Note: the home-screen app and a normal Safari tab keep **separate** notebooks.
Use the home-screen app, so your data is always in the same place. Your phone
and your computer do not share data yet; a backup file can carry it across.

## Working offline

The first time you open Study Mate with internet, a helper called a
**service worker** (`sw.js`) saves a copy of every file the app needs on your
phone. After that the app opens even in airplane mode. A new version
downloads in the background; you see it the next time you open the app.

## Undo a mistake with git

Git saves "undo points" called commits. To see them:
```
git log --oneline
```
To throw away changes you have not saved yet in one file:
```
git restore js/app.js
```

## Phases

- [x] Phase 1: design and screens with sample data, quick-add homework, scholarship deadlines in the countdown
- [x] Phase 2: real saving, edit and delete homework, timetable editor, countdown editor, backup and export to a file, works offline, Pomodoro timer
- [x] Phase 3: tonight's plan, calendar alerts, week planner, scores and mistakes, habits and sleep, new look for phone and computer
- [x] Weekly report: one long list for the week, with a crossing-off animation
- [ ] Phase 4: sync between phone and computer
- [ ] Phase 5: past paper tracker, syllabus checklist, HSK flashcards, AI planner and quiz
