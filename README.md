# RNG Simulator: online setup

These steps take about 15 minutes. You need a Google account, so **ask a parent to help**, because Firebase is a Google service with its own rules about age and accounts.

## Files

| File | What it is |
|---|---|
| `index.html` | The page itself |
| `logic.js` | Game rules: odds, machines, items, achievements |
| `app.js` | Screens and buttons |
| `net-firebase.js` | Talks to Firebase |
| `net-mock.js` | Pretend Firebase for testing (see the end of this file) |
| `firebase-config.js` | **You paste your Firebase settings here** |
| `firestore.rules` | Security rules. **You paste these into Firebase** |

## 1. Create the Firebase project

1. Go to https://console.firebase.google.com and click **Create a project**.
2. Name it, for example `rng-simulator`. You can turn Google Analytics **off**. Then click **Create project**.
3. Stay on the free **Spark** plan. You don't need a credit card.

## 2. Turn on logins

1. In the left menu, open **Build → Authentication** and click **Get started**.
2. Under **Sign-in method**, turn on **Anonymous**. This gives every player an account automatically.
3. Also turn on **Google** (choose a support email). This lets players log in on other devices.

## 3. Create the database

1. Open **Build → Firestore Database** and click **Create database**.
2. Pick a location close to you (for example `eur3 (europe-west)`) and start in **production mode**.
3. Open the **Rules** tab, delete everything there, paste in the whole `firestore.rules` file, and click **Publish**.

## 4. Connect the game to your project

1. Click the gear ⚙ → **Project settings**. Under **Your apps**, click the web icon `</>`.
2. Give it a nickname and click **Register app**. You do **not** need Firebase Hosting.
3. Firebase shows a `firebaseConfig` with `apiKey`, `authDomain` and so on. Copy those values into `firebase-config.js`, replacing every `PASTE` value.
   (This config is not secret. The security rules are what protect the data.)

## 5. Put it on GitHub Pages

1. On GitHub, create a new **public** repository, for example `rng-simulator`.
2. Click **Add file → Upload files**, drag in **all** the files from this folder, and click **Commit changes**.
3. Go to **Settings → Pages**. Under *Branch*, choose `main` and `/ (root)`, then click **Save**.
4. After 1 to 2 minutes your game is live at `https://YOUR-GITHUB-NAME.github.io/rng-simulator/`.

## 6. Allow Google login on your site

In Firebase, go to **Authentication → Settings → Authorized domains → Add domain** and add `YOUR-GITHUB-NAME.github.io`.

## 7. Test it

Open the game, pick a nickname and spin. Then send the link to a friend and try trading!

---

### Test mode (no Firebase needed)

Add `?mock` to the address, for example `index.html?mock`, and open it in **two tabs of the same browser**. Each tab acts as a different player, so you can try nicknames, trading, friends and announcements. Test mode only works inside your own browser. The page needs to be opened from a web server (GitHub Pages works), not by double-clicking the file.

### Free plan limits

The free plan allows about 50,000 reads and 20,000 writes per day. That's plenty for you and your friends. The game saves about every 10 seconds while you play. If you ever hit the limit, online features pause until the next day.

### About cheating (please read)

The free plan has no "server code", so spins are rolled in each player's own browser. The security rules stop players from changing *other people's* things: they can't steal items, edit someone else's save, take someone's nickname, change the other side of a trade, or skip the trade countdown. But someone who really knows code could still give *themselves* money or items and show up high on the leaderboards. Making that impossible needs the paid **Blaze** plan with Cloud Functions, which can be added later.

---

## Owner admin powers

Whoever owns the nickname **AbtinOwner**, **AbtinOwner_2** or **AbtinOwner_3** is an owner. Owners get:
- a rainbow **OWNER** tag on their name
- a red and gold **Admin Panel** button at the top

**Important:** when you update the game, also paste the new `firestore.rules` into Firebase (Firestore → Rules → Publish). Without the new rules, the admin powers that affect other players won't work.

---

## Realtime Database (Chat and profile pictures)

1. Firebase → **Databases & Storage → Realtime Database → Create database**.
2. Location: **Belgium (europe-west1)**. Choose **Start in locked mode** → **Enable**.
3. Open the **Rules** tab, delete everything, paste the whole `database.rules.json` file, click **Publish**.
4. On the **Data** tab, look at the link at the top. It must match `databaseURL` in `firebase-config.js`. If it's different, copy your link into that file.
