import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Unsubscribe,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  firebaseClientConfig,
  firebaseConfigSource,
  getCurrentHostname,
  isFirebaseConfigured,
  type FirebaseConfigSource,
} from '@/src/config/firebase';
import { firebaseAuth } from './firebaseApp';

firebaseAuth.useDeviceLanguage();

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface AuthSignInErrorDetails {
  code: string;
  title: string;
  message: string;
  hostname: string;
  projectId: string;
  authDomain: string;
  configSource: FirebaseConfigSource;
  missingEnvVars: string[];
  isUnauthorizedDomain: boolean;
}

function getMissingViteFirebaseEnvVars(): string[] {
  const required: [string, string | undefined][] = [
    ['VITE_FIREBASE_API_KEY', import.meta.env.VITE_FIREBASE_API_KEY],
    ['VITE_FIREBASE_AUTH_DOMAIN', import.meta.env.VITE_FIREBASE_AUTH_DOMAIN],
    ['VITE_FIREBASE_PROJECT_ID', import.meta.env.VITE_FIREBASE_PROJECT_ID],
    ['VITE_FIREBASE_APP_ID', import.meta.env.VITE_FIREBASE_APP_ID],
  ];
  return required
    .filter(([, value]) => !value || !value.trim())
    .map(([name]) => name);
}

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]'
  );
}

export function formatFirebaseAuthError(error: unknown): AuthSignInErrorDetails {
  const hostname = getCurrentHostname();
  const projectId = firebaseClientConfig.projectId || '(unconfigured)';
  const authDomain = firebaseClientConfig.authDomain || '(unconfigured)';
  const missingEnvVars = getMissingViteFirebaseEnvVars();

  const rawCode =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';
  const rawMessage =
    error instanceof Error
      ? error.message
      : 'Google sign-in was cancelled or failed.';

  if (
    rawCode === 'auth/unauthorized-domain' ||
    rawMessage.includes('auth/unauthorized-domain')
  ) {
    return {
      code: 'auth/unauthorized-domain',
      title: 'This website domain is not authorized for Google sign-in',
      message: `Firebase project "${projectId}" rejected sign-in from "${hostname || 'this host'}". Add this exact hostname to Firebase Console > Authentication > Settings > Authorized domains for project "${projectId}".`,
      hostname,
      projectId,
      authDomain,
      configSource: firebaseConfigSource,
      missingEnvVars,
      isUnauthorizedDomain: true,
    };
  }

  if (rawCode === 'auth/popup-blocked') {
    return {
      code: rawCode,
      title: 'Sign-in popup was blocked',
      message:
        'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.',
      hostname,
      projectId,
      authDomain,
      configSource: firebaseConfigSource,
      missingEnvVars,
      isUnauthorizedDomain: false,
    };
  }

  if (
    rawCode === 'auth/popup-closed-by-user' ||
    rawCode === 'auth/cancelled-popup-request'
  ) {
    return {
      code: rawCode,
      title: 'Sign-in cancelled',
      message: 'The Google sign-in window was closed before completing sign-in.',
      hostname,
      projectId,
      authDomain,
      configSource: firebaseConfigSource,
      missingEnvVars,
      isUnauthorizedDomain: false,
    };
  }

  if (rawCode === 'auth/operation-not-allowed') {
    return {
      code: rawCode,
      title: 'Google sign-in provider is not enabled',
      message: `Enable the Google sign-in provider in Firebase Console for project "${projectId}" under Authentication > Sign-in method.`,
      hostname,
      projectId,
      authDomain,
      configSource: firebaseConfigSource,
      missingEnvVars,
      isUnauthorizedDomain: false,
    };
  }

  if (rawCode === 'auth/network-request-failed') {
    return {
      code: rawCode,
      title: 'Network error during sign-in',
      message:
        'Unable to reach Firebase Authentication. Check your connection and try again.',
      hostname,
      projectId,
      authDomain,
      configSource: firebaseConfigSource,
      missingEnvVars,
      isUnauthorizedDomain: false,
    };
  }

  if (rawCode === 'auth/configuration-error') {
    return {
      code: rawCode,
      title: 'Firebase authentication is incomplete',
      message: rawMessage,
      hostname,
      projectId,
      authDomain,
      configSource: firebaseConfigSource,
      missingEnvVars,
      isUnauthorizedDomain: false,
    };
  }

  return {
    code: rawCode || 'auth/unknown',
    title: 'Google sign-in failed',
    message: rawMessage,
    hostname,
    projectId,
    authDomain,
    configSource: firebaseConfigSource,
    missingEnvVars,
    isUnauthorizedDomain: false,
  };
}

export const authService = {
  getCurrentUser(): FirebaseUser | null {
    return firebaseAuth.currentUser;
  },

  subscribeToAuthState(
    callback: (user: FirebaseUser | null) => void
  ): Unsubscribe {
    return onAuthStateChanged(firebaseAuth, callback);
  },

  async signInWithGoogle(): Promise<FirebaseUser> {
    if (!isFirebaseConfigured()) {
      const err = new Error(
        'Firebase client configuration is missing required fields (apiKey, authDomain, projectId, appId).'
      ) as Error & { code: string };
      err.code = 'auth/configuration-error';
      throw err;
    }

    if (
      typeof window !== 'undefined' &&
      window.location.protocol !== 'https:' &&
      !isLocalHostname(window.location.hostname)
    ) {
      const err = new Error(
        `Google sign-in requires HTTPS on "${window.location.hostname}". Open this app over https:// and try again.`
      ) as Error & { code: string };
      err.code = 'auth/configuration-error';
      throw err;
    }

    const credential = await signInWithPopup(firebaseAuth, googleProvider);
    return credential.user;
  },

  async signOut(): Promise<void> {
    await firebaseSignOut(firebaseAuth);
  },

  async getIdToken(forceRefresh = false): Promise<string | null> {
    await firebaseAuth.authStateReady();
    const current = firebaseAuth.currentUser;
    if (!current) {
      return null;
    }
    return current.getIdToken(forceRefresh);
  },
};
