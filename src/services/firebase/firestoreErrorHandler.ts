import { firebaseClientConfig, firebaseConfigSource } from '@/src/config/firebase';
import { firebaseAuth } from './firebaseApp';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  console.error('Firestore Diagnostic Context:', {
    projectId: firebaseClientConfig.projectId,
    databaseId: firebaseClientConfig.firestoreDatabaseId,
    configSource: firebaseConfigSource,
    operationType,
    path,
    uid: errInfo.authInfo.userId ?? null,
    emailVerified: errInfo.authInfo.emailVerified ?? null,
  });
  throw new Error(JSON.stringify(errInfo));
}

export function isFirestorePermissionError(error: unknown): boolean {
  if (!error) {
    return false;
  }
  const code =
    typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  if (code === 'permission-denied' || code.endsWith('/permission-denied')) {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return message.toLowerCase().includes('missing or insufficient permissions');
}

export function formatFirestoreErrorForUi(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message : String(error);

  try {
    const parsed = JSON.parse(rawMessage) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed.error === 'string' && parsed.operationType) {
      const target = parsed.path ? ` on "${parsed.path}"` : '';
      const isPermissionError = parsed.error
        .toLowerCase()
        .includes('missing or insufficient permissions');

      if (isPermissionError) {
        if (firebaseConfigSource === 'env-override') {
          return `Firestore permission denied during ${parsed.operationType}${target} in Firebase project "${firebaseClientConfig.projectId}" (database: "${firebaseClientConfig.firestoreDatabaseId}"). Publish matching Firestore security rules in Firebase Console for "${firebaseClientConfig.projectId}" and retry.`;
        }
        return `Firestore permission denied during ${parsed.operationType}${target} (project: ${firebaseClientConfig.projectId}). Verify you are signed in with your verified Google account and retry.`;
      }
      return `Firestore ${parsed.operationType} failed${target}: ${parsed.error}`;
    }
  } catch {
    // Non-JSON error; return message directly
  }

  return rawMessage || 'Failed to load workspaces and documents.';
}

