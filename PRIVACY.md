# Privacy Policy — EduTrack

**Last updated:** December 2026  
**Architecture:** Local-first, offline-capable Android application (Capacitor 7)

EduTrack is designed so your academic data stays on your device by default. All core features (timetable, attendance tracking, tasks, exams, library files, local groups, widgets, and class alarms) work without an account or internet connection.

---

## 1. On-Device Data Storage

- **Planner Data:** Classes, attendance history, tasks, exams, syllabus progress, and groups are stored locally in `localStorage` and Android `SharedPreferences` (`@capacitor/preferences`).
- **Uploaded Notes & Papers:** Attachments and extracted text are stored locally in IndexedDB (`klas_storage_db`).
- **No Telemetry or Ads:** EduTrack includes zero advertising SDKs, analytics trackers, or crash-reporting third-party servers.

---

## 2. Optional Google Sign-In & Google Drive Backup

Signing in with Google is **100% optional** and only used for personal backup and restore.

- **Minimal Scopes:** Uses `openid`, `email`, `profile`, and `https://www.googleapis.com/auth/drive.appdata`. EduTrack cannot read or alter any files outside its hidden app-specific Drive folder.
- **On-Device Encryption:** Backups are encrypted on your device using **AES-GCM-256** (with PBKDF2 key derivation) before leaving your phone.
- **Secure Token Storage:** OAuth access tokens and expiry metadata are stored only in Android Keystore-backed storage (`SecureStorageBridgePlugin`), never in `localStorage` or unencrypted preferences, and are never logged.
- **Full Deletion:** You can delete your Drive backup and sign out at any time from **Settings → Account & Backup → Delete my cloud data**.

---

## 3. Study with Gemini & Optional API Key

- **Study with Gemini Tab:** Study prompts are assembled locally on your phone. Nothing leaves your device unless you tap **Copy**, **Share to Gemini**, or **Send to Gemini Notebook**.
- **Bring Your Own Key (Optional):** If you enter your own Google AI Studio Gemini API key in Settings for OCR timetable scanning or AI features:
  - Requests go directly from your device to Google's Generative Language API via `CapacitorHttp`.
  - Your API key is saved only on your device and is **excluded** from Google Drive backups.
  - Note that Google AI Studio free-tier terms allow Google to review free-tier API prompts; use a paid Google Cloud project key for confidential material.

---

## 4. Local Groups & Timetable Cards (`.edutrack`)

- **No Server Required:** Groups and common free-time comparisons run entirely offline on your device.
- **Safe Sharing Defaults:** When exporting a `.edutrack` timetable card or link, EduTrack defaults to **busy/free time blocks only** unless you explicitly opt in to include class names.
- **Strict Exclusion:** Attendance records, marks, files, tasks, and email addresses are **never** included in shared timetable cards.

---

## 5. Erasing Your Data

- **Erase Local Data:** Open **Settings → Reset Data** to wipe all local classes, tasks, notes, groups, account details, and saved API keys from your device.
- **Erase Cloud Backup:** Open **Settings → Delete my cloud data** to permanently delete your encrypted Drive `appDataFolder` backup.
