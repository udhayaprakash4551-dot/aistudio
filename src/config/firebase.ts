import firebaseAppletConfig from '@/firebase-applet-config.json';

/**
 * Firebase Web SDK client configuration.
 * Uses a complete atomic VITE_FIREBASE_* override when all core client keys are set
 * (for custom/production deployments), otherwise falls back to firebase-applet-config.json
 * so partial env overrides can never produce a mismatched multi-project config.
 */
export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
}

export type FirebaseConfigSource = 'env-override' | 'firebase-applet-config.json';

function normalizeAuthDomain(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim();
}

const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '';
const envAuthDomain = normalizeAuthDomain(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN);
const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '';
const envAppId = import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '';
const envStorageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '';
const envMessagingSenderId =
  import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '';
const envDatabaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID?.trim() || '';

const hasCompleteEnvOverride = Boolean(
  envApiKey && envAuthDomain && envProjectId && envAppId
);

export const firebaseConfigSource: FirebaseConfigSource = hasCompleteEnvOverride
  ? 'env-override'
  : 'firebase-applet-config.json';

export const firebaseClientConfig: FirebaseClientConfig = hasCompleteEnvOverride
  ? {
      apiKey: envApiKey,
      authDomain: envAuthDomain,
      projectId: envProjectId,
      storageBucket: envStorageBucket,
      messagingSenderId: envMessagingSenderId,
      appId: envAppId,
      firestoreDatabaseId: envDatabaseId || '(default)',
    }
  : {
      apiKey: (firebaseAppletConfig.apiKey || '').trim(),
      authDomain: normalizeAuthDomain(firebaseAppletConfig.authDomain),
      projectId: (firebaseAppletConfig.projectId || '').trim(),
      storageBucket: (firebaseAppletConfig.storageBucket || '').trim(),
      messagingSenderId: (firebaseAppletConfig.messagingSenderId || '').trim(),
      appId: (firebaseAppletConfig.appId || '').trim(),
      firestoreDatabaseId:
        (firebaseAppletConfig.firestoreDatabaseId || '').trim() || '(default)',
    };

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseClientConfig.apiKey &&
      firebaseClientConfig.authDomain &&
      firebaseClientConfig.projectId &&
      firebaseClientConfig.appId
  );
}

export function getCurrentHostname(): string {
  if (typeof window === 'undefined' || !window.location?.hostname) {
    return '';
  }
  return window.location.hostname;
}
