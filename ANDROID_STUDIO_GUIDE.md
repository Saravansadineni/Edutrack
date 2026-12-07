# EduTrack - Android Studio Compilation Guide 📱🛠️

This guide explains how to open, build, and compile the **EduTrack** app into an Android `.apk` file using Android Studio.

---

## 📂 Project Directory Structure

```text
classpulse-android-app/
├── android/                                  <-- 🎯 OPEN THIS FOLDER IN ANDROID STUDIO!
│   ├── app/
│   │   ├── build.gradle                      <-- Module Gradle config (appId: com.classpulse.app)
│   │   ├── src/
│   │   │   ├── main/
│   │   │   │   ├── AndroidManifest.xml       <-- Native permissions (Alarms, Notifications, Vibrate)
│   │   │   │   ├── java/com/classpulse/app/
│   │   │   │   │   └── MainActivity.java     <-- Android Native Bridge Activity
│   │   │   │   ├── res/                      <-- App launcher icons, splash screen, strings & themes
│   │   │   │   └── assets/public/            <-- Pre-compiled production web assets (HTML, JS, CSS)
│   ├── capacitor-cordova-android-plugins/
│   ├── gradle/wrapper/
│   │   ├── gradle-wrapper.jar
│   │   └── gradle-wrapper.properties
│   ├── build.gradle                          <-- Top-level project build script
│   ├── settings.gradle                       <-- Gradle settings
│   ├── capacitor.settings.gradle             <-- Capacitor plugin links (Haptics, Notifications)
│   └── gradlew.bat                           <-- Windows Gradle wrapper
│
├── src/                                      <-- React 19 Frontend Source Code
│   ├── components/                           <-- UI Components (Today, Attendance, Groups, Tasks, Study)
│   │   ├── Header.tsx
│   │   ├── Navigation.tsx
│   │   ├── HomeView.tsx                      <-- Today hero card, Don't miss & Tasks summary
│   │   ├── ClassesView.tsx                   <-- Attendance, Timetable & Groups segmented view
│   │   ├── GroupsView.tsx                    <-- Local-first availability grid & free-time finder
│   │   ├── TasksView.tsx                     <-- Tasks, Exams & Calendar
│   │   ├── NotesAndPapersTab.tsx             <-- Academic Library (Notes & Question Papers)
│   │   ├── StudyWithGeminiView.tsx           <-- Prompt builder & Gemini export
│   │   └── SettingsModal.tsx                 <-- Alarms, Google Drive Backup & Privacy controls
│   ├── services/
│   │   ├── freeTimeEngine.ts                 <-- Group free-slot overlap calculator
│   │   ├── timetableCardService.ts           <-- .edutrack card export & validation
│   │   ├── driveSyncService.ts               <-- Optional AES-256 encrypted Drive backup
│   │   ├── soundService.ts                   <-- Web Audio API Synthesizer (Chimes, Bells)
│   │   └── widgetService.ts                  <-- Native Android Widget & debug flag bridge
│   ├── data/
│   │   ├── initialData.ts                    <-- Clean empty initial state for users
│   │   └── demoData.ts                       <-- Debug-only synthetic demo dataset
│   ├── types/
│   │   └── index.ts                          <-- TypeScript models
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
│
├── dist/                                     <-- Compiled production web distribution bundle
├── capacitor.config.json                     <-- Capacitor mobile configuration
├── package.json                              <-- Node dependencies & build scripts
├── COMPILE_PROJECT.bat                       <-- 1-Click compiler & sync script
└── OPEN_IN_ANDROID_STUDIO.bat                <-- 1-Click Android Studio launcher
```

---

## 🚀 How to Compile in Android Studio (Step-by-Step)

### Step 1: Prepare & Sync the Project
Run the included batch script by double-clicking it:
```text
COMPILE_PROJECT.bat
```
*(This automatically runs TypeScript compilation, produces the production bundle, and copies all assets into `android/app/src/main/assets/public/`).*

---

### Step 2: Open in Android Studio
You can either:
- Double-click **`OPEN_IN_ANDROID_STUDIO.bat`**, OR
- Open **Android Studio** manually:
  1. Click **File** > **Open...**
  2. Browse to and select the **`android`** folder inside this project:
     ```text
     <project-folder>\android
     ```
  3. Click **OK**.

---

### Step 3: Let Gradle Sync Complete
- When Android Studio opens the project for the first time, it will automatically sync Gradle and resolve dependencies using its built-in JDK.
- Wait until the progress bar at the bottom says **"Gradle sync finished"**.

---

### Step 4: Compile the APK
1. In Android Studio's top menu bar, click:
   **Build** > **Build Bundle(s) / APK(s)** > **Build APK(s)**
2. Android Studio will compile all Java sources, plugins, and web assets.
3. Once the build finishes, a notification will appear in the bottom-right corner:
   > *"APK(s) generated successfully for 1 module: app"*
   > Click **"locate"** to open the folder containing your APK!

---

### Step 5: Locate Your Compiled APK File
Your `.apk` will be saved directly at:
```text
android\app\build\outputs\apk\debug\app-debug.apk
```

---

### Step 6: Install on Your Android Phone
1. Transfer `app-debug.apk` to your phone via USB cable, Google Drive, WhatsApp, or email.
2. On your phone, tap the `.apk` file to install it.
   *(If prompted, allow "Install from unknown sources").*
3. Launch **EduTrack** from your home screen or app drawer!
4. Grant notification permissions when prompted so you receive audio alarms and countdown reminders before your classes start.
