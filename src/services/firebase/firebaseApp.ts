import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import { firebaseClientConfig } from '@/src/config/firebase';

export const firebaseApp: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseClientConfig);

export const firebaseAuth: Auth = getAuth(firebaseApp);

export const firestoreDb: Firestore = getFirestore(
  firebaseApp,
  firebaseClientConfig.firestoreDatabaseId
);

let connectionTested = false;

/**
 * Verifies live Firestore connectivity at startup against the provisioned database ID.
 * Permission-denied on the probe path confirms the client reached Firestore online.
 */
export async function verifyFirestoreConnection(): Promise<void> {
  if (connectionTested) {
    return;
  }
  connectionTested = true;
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('the client is offline')
    ) {
      console.error(
        'Firestore client is offline. Verify firebase-applet-config.json and firestoreDatabaseId.'
      );
    }
  }
}

void verifyFirestoreConnection();
