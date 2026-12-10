# still.room

A calm, procedural 3D co-studying world. Start it locally with `npm install` and `npm run dev`. The app works without credentials: the room is populated with three local study buddies and chat is kept in the current browser session.

## Publish on GitHub Pages

The `Publish website` workflow exports the app as a static site and deploys this branch to GitHub Pages on each push. Enable **Settings → Pages → Build and deployment → Source: GitHub Actions** once in the repository. The project site URL is `https://vuongtuannghia.github.io/still.rom/`.

Without Firebase settings the published site stays in demo mode. To enable realtime on Pages, add the `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_DATABASE_URL`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, and `NEXT_PUBLIC_FIREBASE_APP_ID` repository Actions variables; then run the workflow again.

## Enable Firebase Realtime Database

1. Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com/), add a Web app, then create a Realtime Database.
2. Copy the Web app config into `.env.local` at the repository root:

   ```dotenv
   NEXT_PUBLIC_FIREBASE_API_KEY=your-api-key
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   NEXT_PUBLIC_FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project
   NEXT_PUBLIC_FIREBASE_APP_ID=your-app-id
   ```

3. In Firebase Authentication, enable the **Anonymous** sign-in provider. The app signs in anonymously and uses that Firebase UID for its player record.
4. For a quick private demo, start with authenticated reads and per-user presence/chat writes in Realtime Database Rules:

   ```json
   {
     "rules": {
       "rooms": {
         "$room": {
           ".read": "auth != null",
           "players": {
             "$uid": { ".write": "auth != null && auth.uid === $uid" }
           },
           "messages": {
             "$message": { ".write": "auth != null && newData.child('uid').val() === auth.uid" }
           }
         }
       }
     }
   }
   ```

   Add field validation, room membership and rate limits before using a public production room. Do not use public read/write rules.
5. Restart `npm run dev`. Players and room chat are shared under `rooms/still-room-lounge`. Realtime database access is optional; missing config keeps the local demo active.

The world, avatars, furniture, skyline, forest, weather and ambient sound are generated in the browser. No 3D model or image assets are fetched.
