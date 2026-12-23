# Laundry Basket Challenge

A hand-drawn style browser game: throw the right piece of clothing into a moving laundry basket.
Score 20, 40 and 60 points within 120 seconds to unlock three special messages.
Pure HTML, CSS and JavaScript (Canvas). No server, database, login or install.

## How it plays

1. Tap the clothing item that matches **TARGET**. Only the type counts, the color does not: every type comes in four colors, and the target icon changes color as a trap.
2. Hold **POWER** (or the space bar) to charge from 1 to 10. Release to throw.
3. A dashed aim line shows the direction and path of the throw, and grows as the power rises. The basket keeps moving while the item flies, so aim a little ahead of it.

The floor holds 10 dirty items (2 of each type). A correct throw makes the basket glow and sparkle. The basket speeds up after 20 points and again after 40. The 60-point message has a PLAY AGAIN button. Background music and sound effects share the 🔊 button.

| Item | Correct | Wrong item in basket |
|---|---|---|
| Socks | +2 | -4 |
| Underwear | +3 | -6 |
| Shirt | +2 | -4 |
| Trousers | +3 | -6 |
| Jacket | +5 | -10 |

Misses cost nothing. The score never goes below 0. Each message unlocks once per game and pauses the timer.
A new item of the same type appears after each throw, so the target is always available.

## File structure

```
laundry-basket-challenge/
├── index.html          page layout, How to Play, pop-up windows
├── style.css           design for desktop, phone portrait and phone landscape
├── script.js           game logic (settings are in CONFIG at the top)
├── README.md
├── .nojekyll           tells GitHub Pages to serve files as they are (hidden file)
└── assets/
    ├── images/         SVG drawings
    └── sounds/         WAV sound effects
```

## Settings

Edit `CONFIG` at the top of `script.js`:

- `gameSeconds`: game length
- `items`: points for each item
- `stages`: basket speed, how often it turns, pauses and up/down bobbing
- `copiesPerItem`: how many of each item are on the floor
- `musicVolume`: loudness of the background music
- `aimLine`: set to `false` to hide the aim line (harder)
- `powerStepMs`: charging speed (higher is slower and easier to control)
- `milestones`: score thresholds and message text

Basket width is `basketSize` (computer and landscape) and `basketSizePortrait` (phone held upright) in `CONFIG`, as a share of the screen width. Smaller is harder.

After changing files, raise the `v=7` number in `index.html` and `script.js` so browsers load the new version. The home screen shows the version.

## Deploy to GitHub Pages

> A GitHub Pages site is public. Anyone with the link can play and read the three messages, and on a free plan the repository (including the messages in `script.js`) must be public too.

### 1. Create a repository
1. Sign in at <https://github.com>.
2. Click **+** (top right) → **New repository**.
3. Name it `laundry-basket-challenge`, choose **Public**, click **Create repository**.

### 2. Upload the files
1. Unzip the project on your computer.
2. In the new repository click **uploading an existing file**.
3. Open the unzipped `laundry-basket-challenge` folder, select **everything inside it** (including the `assets` folder) and drag it onto the page. `index.html` must be at the top level of the repository.
4. Click **Commit changes**.

`.nojekyll` is hidden on some computers (on a Mac press `Cmd+Shift+.` to show it). This game also works without it, or you can add it with **Add file → Create new file**, named `.nojekyll`.

### 3. Turn on GitHub Pages
1. Repository **Settings** → **Pages**.
2. Under **Build and deployment**, set Source to **Deploy from a branch**.
3. Choose branch **main** and folder **/(root)**, then **Save**.

### 4. Get the public link
Wait a few minutes, then refresh the Pages settings screen. The link looks like:

`https://YOUR-USERNAME.github.io/laundry-basket-challenge/`

### 5. Update the game
Open the file on GitHub and click the pencil icon, or use **Add file → Upload files** to replace files with the same name. Commit, wait a few minutes, then hard-refresh the browser.

## Run locally
Double-click `index.html`. To test it the way a web server serves it: `python3 -m http.server` then open <http://localhost:8000>.

## Test results

Automated in headless Chromium, served from a sub-folder like GitHub Pages. **55 of 55 checks passed.**

| Area | Checked |
|---|---|
| Menus | Start button, full English How to Play |
| Controls | Selecting items, power rising 1→10 and stopping at 10, release to throw |
| Physics | Distance and height increase with each power level, basket keeps moving, aim line matches the throw |
| Layout | All items visible on 14 screen sizes, each item type stays available |
| Scoring | All five correct values, wrong-item double penalty, miss = 0, floor at 0 |
| Messages | 20/40/60 show full text, pause timer and basket, resume, never repeat |
| Game flow | Time-up stops everything, Play Again resets, 60 points reachable using mouse input |
| Sound | All files load, music loops, mute works |
| Devices | Emulated iPhone 13 (portrait and landscape), Pixel 7, iPhone SE touch screens, rotation |
| Errors | No console errors or missing files |

Not tested: real phones, Safari, Edge, how the sounds actually sound, and a live GitHub Pages deployment.
Please play it once on the target phone after publishing.
