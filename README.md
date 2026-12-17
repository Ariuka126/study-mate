# Study Mate

A personal study companion for my iPhone: today's classes, my weekly timetable,
homework, an exam countdown and (soon) a focus timer.

Plain HTML, CSS and JavaScript. No frameworks and no build step.

## What each file does

| File | What it is |
| --- | --- |
| `index.html` | The page itself, plus the lines that let the iPhone install it full-screen. |
| `css/styles.css` | All colours, fonts, spacing and animations ("Aurora glass" look). |
| `js/data.js` | **The only file that holds or saves data.** Saves everything in the browser's localStorage. Swap this later for a synced database. |
| `js/pomodoro.js` | The focus timer rules. Keeps time from the moment a session ends, so a locked screen cannot make it wrong. |
| `sw.js` | The service worker: keeps a copy of the app's files on the phone so it opens with no internet. **Change `VERSION` in it every time you change the app**, so phones pick up the new files. |
| `js/quick-add.js` | Understands what you type in quick add ("physics worksheet friday at 7pm"). |
| `tests/` | Checks you can run on a computer: `TZ=Asia/Ulaanbaatar node tests/data.test.js`, `TZ=Asia/Ulaanbaatar node tests/quick-add.test.js` and `node tests/pomodoro.test.js` |
| `js/app.js` | Draws each screen and reacts to taps. Always asks `data.js` for data. |
| `manifest.webmanifest` | Tells phones the app's name, colours and icon. |
| `icons/` | The home-screen icon in three sizes. |
| `fonts/` | The fonts, stored here so the app works without internet. |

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
from the home screen). So once a week, open **Today**, scroll to the bottom,
tap **Backup**, then **Export backup**, and choose **Save to Files**.
To get your data back, tap **Import backup** and pick that file.

Note: the home-screen app and a normal Safari tab keep **separate** notebooks.
Use the home-screen app, so your data is always in the same place.

## Working offline

The first time you open Study Mate with internet, a helper called a
**service worker** (`sw.js`) saves a copy of every file the app needs on your
phone. After that the app opens even in airplane mode. When you are online it
quietly downloads any new version in the background; you see it the next time
you open the app.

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
- [ ] Phase 3: calendar (.ics) export for reminders, daily summary
- [ ] Phase 4: past paper tracker, syllabus topic checklist, study log and streak, timer linked to a task
- [ ] Phase 5: sync across devices, HSK flashcards, revision reminders, AI planner and quiz
