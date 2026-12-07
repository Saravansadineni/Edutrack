/**
 * Authentication & Cloud Services Configuration
 *
 * For production and regular users, the Google Cloud OAuth 2.0 Web Client ID
 * is defined here. Normal users do not need to enter or configure any Client ID.
 *
 * Developers can override this value in the Developer Diagnostics screen on debug builds.
 */

export const AUTH_CONFIG = {
  // Google Cloud OAuth 2.0 Web Client ID (from Google Cloud Console -> Credentials -> OAuth 2.0 Client IDs -> Web application)
  GOOGLE_WEB_CLIENT_ID: '409329947768-dcqdsaigk0tmpvackojnm7vrh1drdudq.apps.googleusercontent.com',

  // Google Drive scopes used by EduTrack
  DRIVE_APP_DATA_SCOPE: 'https://www.googleapis.com/auth/drive.appdata',
};
