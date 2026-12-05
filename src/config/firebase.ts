import firebaseAppletConfig from '@/firebase-applet-config.json';

/**
 * Firebase Web SDK client configuration loaded from provisioned firebase-applet-config.json.
 * Public Web SDK identifiers only; server credentials never live in frontend code.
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

export const firebaseClientConfig: FirebaseClientConfig = {
  apiKey: firebaseAppletConfig.apiKey || import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain:
    firebaseAppletConfig.authDomain || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId:
    firebaseAppletConfig.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket:
    firebaseAppletConfig.storageBucket ||
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    '',
  messagingSenderId:
    firebaseAppletConfig.messagingSenderId ||
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    '',
  appId: firebaseAppletConfig.appId || import.meta.env.VITE_FIREBASE_APP_ID || '',
  firestoreDatabaseId:
    firebaseAppletConfig.firestoreDatabaseId ||
    import.meta.env.VITE_FIREBASE_DATABASE_ID ||
    '(default)',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseClientConfig.apiKey &&
      firebaseClientConfig.projectId &&
      firebaseClientConfig.appId
  );
}
