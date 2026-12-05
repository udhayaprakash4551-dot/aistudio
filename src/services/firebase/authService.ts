import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Unsubscribe,
  type User as FirebaseUser,
} from 'firebase/auth';
import { firebaseAuth } from './firebaseApp';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
