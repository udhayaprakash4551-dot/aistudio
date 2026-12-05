import type { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth as AdminAuth } from 'firebase-admin/auth';
import { serverEnv } from '../config/env.ts';
import { AppError } from './errorHandler.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

const ADMIN_APP_PREFIX = 'knowly-firebase-admin';

const cachedAdminAuthByProject = new Map<string, AdminAuth>();

function getAllowedFirebaseProjectIds(): string[] {
  const candidates = [
    serverEnv.firebaseProjectId,
    serverEnv.firebaseProjectIdConflict?.configProjectId,
    serverEnv.firebaseProjectIdConflict?.envProjectId,
    process.env.VITE_FIREBASE_PROJECT_ID?.trim(),
    'level-catwalk-r0h4j',
    'project-echo-3c86f',
  ];
  return Array.from(
    new Set(candidates.filter((id): id is string => Boolean(id && id.trim())))
  );
}

interface SafeJwtDiagnostics {
  segmentCount: number;
  alg: string | null;
  hasKid: boolean;
  aud: string | null;
  iss: string | null;
  isExpired: boolean | null;
  projectMismatch: boolean | null;
}

/**
 * Extracts ONLY non-sensitive structural metadata from a JWT for server-side error
 * diagnostics. Never returns or logs the raw token, signature, email, or uid.
 */
function inspectJwtMetadataSafely(
  token: string,
  expectedProjectId: string
): SafeJwtDiagnostics {
  const parts = token.split('.');
  const base: SafeJwtDiagnostics = {
    segmentCount: parts.length,
    alg: null,
    hasKid: false,
    aud: null,
    iss: null,
    isExpired: null,
    projectMismatch: null,
  };

  if (parts.length !== 3) {
    return base;
  }

  try {
    const header = JSON.parse(
      Buffer.from(parts[0], 'base64url').toString('utf8')
    ) as { alg?: unknown; kid?: unknown };
    const payload = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8')
    ) as { aud?: unknown; iss?: unknown; exp?: unknown };

    const aud = typeof payload.aud === 'string' ? payload.aud : null;
    const iss = typeof payload.iss === 'string' ? payload.iss : null;
    const exp = typeof payload.exp === 'number' ? payload.exp : null;
    const nowSec = Math.floor(Date.now() / 1000);
    const allowedProjects = getAllowedFirebaseProjectIds();

    return {
      segmentCount: 3,
      alg: typeof header.alg === 'string' ? header.alg : null,
      hasKid: typeof header.kid === 'string' && header.kid.length > 0,
      aud,
      iss,
      isExpired: exp !== null ? exp <= nowSec : null,
      projectMismatch:
        aud !== null && expectedProjectId
          ? !allowedProjects.includes(aud)
          : null,
    };
  } catch {
    return base;
  }
}

function getFirebaseAdminAuth(tokenAud?: string | null): AdminAuth {
  const allowedProjects = getAllowedFirebaseProjectIds();
  const projectId =
    tokenAud && allowedProjects.includes(tokenAud)
      ? tokenAud
      : serverEnv.firebaseProjectId || allowedProjects[0] || '';

  if (!projectId) {
    console.error(
      '[Knowly Auth] Firebase Admin Auth is unconfigured: no projectId found in firebase-applet-config.json or FIREBASE_PROJECT_ID.'
    );
    throw new AppError(
      'Firebase authentication is not configured on the server.',
      503,
      'AUTH_NOT_CONFIGURED'
    );
  }

  const cached = cachedAdminAuthByProject.get(projectId);
  if (cached) {
    return cached;
  }

  const appName = `${ADMIN_APP_PREFIX}-${projectId}`;
  // Initialize a dedicated named app with projectId ONLY — verifying Firebase ID tokens
  // uses Google's public X.509 certificates and requires zero service-account IAM secrets.
  const existingApp = getApps().find((candidate) => candidate.name === appName);
  const app = existingApp ?? initializeApp({ projectId }, appName);

  console.info(
    `[Knowly Auth] Firebase Admin token verifier ready (projectId="${projectId}", source="${serverEnv.firebaseProjectIdSource}")`
  );

  const authInstance = getAuth(app);
  cachedAdminAuthByProject.set(projectId, authInstance);
  return authInstance;
}

export function getAuthenticatedUser(req: Request): AuthenticatedUser {
  if (!req.authUser) {
    throw new AppError(
      'Authentication required to access this resource.',
      401,
      'AUTH_REQUIRED'
    );
  }
  return req.authUser;
}

/**
 * Express middleware verifying Firebase Authentication Bearer ID tokens on protected API routes.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    console.warn('[Knowly Auth] 401 Rejected request (missing or malformed Authorization header)', {
      method: req.method,
      path: req.originalUrl,
      hasAuthHeader: Boolean(authHeader),
      hasBearerPrefix: Boolean(authHeader?.startsWith('Bearer ')),
      configuredProjectId: serverEnv.firebaseProjectId || null,
    });
    next(
      new AppError(
        'Missing or malformed Authorization Bearer token.',
        401,
        'AUTH_REQUIRED'
      )
    );
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    console.warn('[Knowly Auth] 401 Rejected request (empty Bearer token)', {
      method: req.method,
      path: req.originalUrl,
      configuredProjectId: serverEnv.firebaseProjectId || null,
    });
    next(new AppError('Empty Authorization token.', 401, 'AUTH_REQUIRED'));
    return;
  }

  const jwtMeta = inspectJwtMetadataSafely(token, serverEnv.firebaseProjectId);

  try {
    const adminAuth = getFirebaseAdminAuth(jwtMeta.aud);
    const decoded = await adminAuth.verifyIdToken(token);

    if (!decoded.email_verified) {
      console.warn('[Knowly Auth] 403 Rejected request (email not verified)', {
        method: req.method,
        path: req.originalUrl,
        configuredProjectId: serverEnv.firebaseProjectId,
      });
      next(
        new AppError(
          'A verified email address is required to access Echo.',
          403,
          'EMAIL_NOT_VERIFIED'
        )
      );
      return;
    }

    req.authUser = {
      uid: decoded.uid,
      email: decoded.email ?? '',
      displayName: typeof decoded.name === 'string' ? decoded.name : '',
      emailVerified: Boolean(decoded.email_verified),
    };
    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }

    const firebaseErr = error as { code?: unknown; message?: unknown };
    const errorCode =
      typeof firebaseErr?.code === 'string' ? firebaseErr.code : 'unknown';
    const errorMessage =
      typeof firebaseErr?.message === 'string'
        ? firebaseErr.message
        : 'Unknown verification error';
    const jwtMeta = inspectJwtMetadataSafely(token, serverEnv.firebaseProjectId);

    const failureReason =
      errorCode === 'auth/id-token-expired' || jwtMeta.isExpired
        ? 'expired_token'
        : jwtMeta.projectMismatch
          ? 'project_mismatch'
          : errorCode === 'auth/id-token-revoked'
            ? 'revoked_token'
            : 'invalid_token';

    console.warn('[Knowly Auth] 401 Firebase ID token verification failed', {
      method: req.method,
      path: req.originalUrl,
      reason: failureReason,
      firebaseErrorCode: errorCode,
      firebaseErrorMessage: errorMessage,
      configuredProjectId: serverEnv.firebaseProjectId || null,
      tokenAud: jwtMeta.aud,
      tokenIss: jwtMeta.iss,
      tokenAlg: jwtMeta.alg,
      tokenHasKid: jwtMeta.hasKid,
      tokenSegmentCount: jwtMeta.segmentCount,
      tokenExpired: jwtMeta.isExpired,
      projectMismatch: jwtMeta.projectMismatch,
    });

    next(
      new AppError(
        failureReason === 'expired_token'
          ? 'Your authentication session expired. Please sign in again.'
          : 'Invalid or expired authentication token. Please sign in again.',
        401,
        'INVALID_AUTH_TOKEN'
      )
    );
  }
}
