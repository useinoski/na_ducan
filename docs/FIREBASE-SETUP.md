# Set up Firebase for Na dućan (about 5 minutes)

Firebase is Google's free online database. The app uses it so everyone in a group sees the same entries.

## 1. Create the project
1. Go to https://console.firebase.google.com and sign in with your Google account.
2. Click **Create a project**, name it `na-ducan`, and turn **Google Analytics** off. Click **Create project**.

## 2. Turn on anonymous sign-in
1. In the left menu open **Build > Authentication** and click **Get started**.
2. On **Sign-in method**, choose **Anonymous**, switch it on, and click **Save**.

This lets the app connect without anyone making an account.

## 3. Create the database
1. Open **Build > Firestore Database** and click **Create database**.
2. Pick the location `europe-west3 (Frankfurt)` (or the one closest to you), then choose **Start in production mode**.
3. Open the **Rules** tab, replace everything with the text below, and click **Publish**.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /groups/{groupId} {
      allow get, create, update: if request.auth != null;
      allow list, delete: if false;
      match /entries/{entryId} {
        allow read, write: if request.auth != null;
      }
    }
  }
}
```

With these rules, a group can only be opened by someone who has its invite code.

## 4. Get the config and send it to me
1. Click the gear icon next to **Project Overview**, then **Project settings**.
2. Under **Your apps**, click the **</>** (Web) icon, name it `Na dućan`, and click **Register app**. Skip the hosting option.
3. You'll see a block that starts with `const firebaseConfig = {`. Copy everything between the `{ }` and paste it into our chat.

These values are not passwords. They only tell the app which Firebase project to connect to.
