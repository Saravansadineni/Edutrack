# EduTrack

A calm, fast, **local-first** academic planner for Android built with **React 19**, **TypeScript**, **Tailwind CSS**, and **Capacitor 7**.

EduTrack keeps your timetable, attendance targets, deadlines, study library, local study groups, and optional encrypted Google Drive backups on your own device — with no required login and zero ads or telemetry.

---

## Screenshots

<table>
  <tr>
    <td align="center"><strong>Today (Dark)</strong></td>
    <td align="center"><strong>Today (Light)</strong></td>
    <td align="center"><strong>Attendance</strong></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/today-dark.png" width="230" alt="Today Dark View" /></td>
    <td><img src="docs/screenshots/today-light.png" width="230" alt="Today Light View" /></td>
    <td><img src="docs/screenshots/attendance-dark.png" width="230" alt="Attendance View" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Timetable</strong></td>
    <td align="center"><strong>Groups &amp; Availability Grid</strong></td>
    <td align="center"><strong>Common Free Slots</strong></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/timetable-dark.png" width="230" alt="Timetable View" /></td>
    <td><img src="docs/screenshots/groups-dark.png" width="230" alt="Groups Grid View" /></td>
    <td><img src="docs/screenshots/groups-free-dark.png" width="230" alt="Common Free Slots View" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Tasks &amp; Deadlines</strong></td>
    <td align="center"><strong>Academic Library</strong></td>
    <td align="center"><strong>Study with Gemini</strong></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/tasks-dark.png" width="230" alt="Tasks View" /></td>
    <td><img src="docs/screenshots/files-dark.png" width="230" alt="Files Library View" /></td>
    <td><img src="docs/screenshots/study-dark.png" width="230" alt="Study with Gemini View" /></td>
  </tr>
</table>

---

## Features

- **Today Hero View:** Live *In class now* / *Next in X min* status with one-tap **Mark present**, *Don't miss* urgent deadlines and low-attendance alerts, and upcoming tasks.
- **Attendance First:** Sorts riskiest courses first (`< 75%`), leads with clear guidance (*"Safe: miss X"* or *"Attend the next N"*), and includes a **Skip check** calculator.
- **Weekly Timetable:** Day selector highlighting live classes, room/slot details, and conflict checks when adding sessions.
- **Local-First Groups & `.edutrack` Cards:** Share a minimal `.edutrack` timetable card (busy/free blocks by default, zero marks/attendance/tasks), import friends' cards offline, view everyone's schedule grid, and find common free slots.
- **Tasks, Exams & Academic Calendar:** Natural-language quick add (`local NLP`), filter chips (`All`, `This week`, `Labs`, `Study`, `Done`), and deadline reminders.
- **Academic Library:** Search across filenames and extracted note text, organize by subject folders, and keep files on-device in IndexedDB.
- **Study with Gemini:** Build structured prompts (*Summarise*, *Quiz Me*, *Flashcards*, *Past-Paper Prep*) from your notes and share to Gemini or Gemini Notebook, with optional BYOK Gemini API support.
- **Android Native Extras:** Home screen widget (`EdutrackWidgetProvider`), local pre-class alarms (`beep.wav`), and optional **AES-256** encrypted Google Drive `appDataFolder` backup with Keystore-backed token storage.

---

## Privacy & Security

EduTrack works completely offline without signing in. See [PRIVACY.md](PRIVACY.md) for details on:
- On-device storage (`localStorage`, `@capacitor/preferences`, IndexedDB, Android Keystore)
- Minimal Google Drive scopes (`drive.appdata` only) and client-side AES-GCM-256 encryption
- Busy-only default sharing for `.edutrack` timetable cards

---

## Getting Started

### Prerequisites
- **Node.js** 22+ and **npm**
- **Android Studio** (or Android SDK + JDK 17+) to compile the Android APK

### 1. Install Dependencies & Environment Setup

```bash
npm install
cp .env.example .env
```

`.env` values are optional (`VITE_GOOGLE_WEB_CLIENT_ID`, `PORT`, `GEMINI_API_KEY` for local development).

### 2. Run Locally (Web Preview)

```bash
npm run dev
```

### 3. Run Automated Tests

```bash
npm test -- --watchAll=false
```

### 4. Build & Sync to Android

```bash
npm run build
npx cap sync android
```

To build a debug APK directly from the command line:

```powershell
cd android
.\gradlew.bat assembleDebug
```

For full Android Studio instructions, see [ANDROID_STUDIO_GUIDE.md](ANDROID_STUDIO_GUIDE.md).

---

## Tech Stack

- **Frontend:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS 3, Lucide Icons
- **Mobile Runtime:** Capacitor 7 (`@capacitor/app`, `@capacitor/filesystem`, `@capacitor/haptics`, `@capacitor/local-notifications`, `@capacitor/preferences`, `@capacitor/share`, `@capgo/capacitor-social-login`)
- **Native Android Bridges:** Custom Java plugins for Android Keystore secure storage (`SecureStorageBridgePlugin`), home screen widget updates (`WidgetBridgePlugin`), and deadline alarms (`ReminderBridgePlugin`)

---

## License

Licensed under the [MIT License](LICENSE).
