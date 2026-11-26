# Na dućan

A shared food-fund tracker for groups. Log what was spent on shopping and who added money to the pot, and everyone in the group sees the same running balance, calendar, weekly totals and per-person summaries.

- **Android:** a Capacitor app (`android/`).
- **iPhone and browsers:** the same screens as a home-screen web app on Firebase Hosting (https://na-ducan.web.app).
- **Sharing:** Firebase (anonymous sign-in + Firestore). Each group has an invite code; anyone with the code can join.

## Try it
- **iPhone or any browser:** open https://na-ducan.web.app. On iPhone, tap Share > Add to Home Screen.
- **Android:** download the APK from the [latest release](https://github.com/useinoski/na_ducan/releases/latest) and install it (allow installs from unknown sources when asked).

## Layout
- `www/index.html`: the screens (groups, balance, entry form, calendar, weeks, summaries)
- `www/firebase-config.js`: Firebase web config. With placeholders, the app keeps data only on the phone.
- `src/app-store.js`: Firebase data layer, bundled into `www/app-store.js`
- `www/store.js`: on-phone storage fallback
- `firestore.rules`: database rules
- `firebase.json`, `.firebaserc`: Firebase Hosting setup for the web app
- `docs/FIREBASE-SETUP.md`: how to set up your own Firebase project

## Build the Android APK
Needs JDK 17+, Node 18+ and the Android SDK (platform 34 + build-tools 34).

    npm install
    npx esbuild src/app-store.js --bundle --minify --format=iife --target=chrome90 --outfile=www/app-store.js
    npx cap sync android
    cd android && ./gradlew assembleDebug

The APK ends up at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Deploy the web app

    npx firebase-tools deploy --only hosting

## Data model (Firestore)
- `groups/{groupId}`: `{ name, createdAt }`. The group id is also the invite code.
- `groups/{groupId}/entries/{entryId}`: `{ kind: expense|topup|adjust, date: YYYY-MM-DD, amount, parts[], person, method, note, createdAt }`

## About the Firebase config
The values in `www/firebase-config.js` are not secret: every Firebase web app ships them to the browser. Access to the data is controlled by `firestore.rules`, which only let a signed-in app open a group whose invite code it already knows, and never list all groups.
