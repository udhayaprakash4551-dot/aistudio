import { isFirebaseConfigured } from '@/src/config/firebase';
import type { User, UserPreferences } from '@/src/types';

const PREFERENCES_KEY = 'knowly_ai_user_preferences_v1';

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'light',
  defaultWorkspaceId: null,
  compactDocumentRows: false,
};

/**
 * Storage & Auth adapter abstraction designed for seamless Phase 2 Firebase integration.
 * LocalPreferencesStorage handles non-sensitive UI preferences only (no tokens or secrets).
 */
export interface UserProfileAdapter {
  readonly providerName: 'local_session' | 'firebase';
  isCloudConfigured(): boolean;
  getCurrentUser(): User;
  loadPreferences(): UserPreferences;
  savePreferences(preferences: UserPreferences): void;
}

class LocalUserProfileAdapter implements UserProfileAdapter {
  public readonly providerName = 'local_session' as const;

  public isCloudConfigured(): boolean {
    return isFirebaseConfigured();
  }

  public getCurrentUser(): User {
    return {
      id: 'local-workspace-owner',
      displayName: 'Workspace Owner',
      email: 'local@knowly.workspace',
      role: 'owner',
      authProvider: 'local_session',
      createdAt: '2026-01-01T00:00:00.000Z',
      preferences: this.loadPreferences(),
    };
  }

  public loadPreferences(): UserPreferences {
    try {
      const raw = window.localStorage.getItem(PREFERENCES_KEY);
      if (!raw) {
        return { ...DEFAULT_PREFERENCES };
      }
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        theme:
          parsed.theme === 'light' ||
          parsed.theme === 'dark' ||
          parsed.theme === 'system'
            ? parsed.theme
            : DEFAULT_PREFERENCES.theme,
        defaultWorkspaceId:
          typeof parsed.defaultWorkspaceId === 'string'
            ? parsed.defaultWorkspaceId
            : null,
        compactDocumentRows: Boolean(parsed.compactDocumentRows),
      };
    } catch {
      return { ...DEFAULT_PREFERENCES };
    }
  }

  public savePreferences(preferences: UserPreferences): void {
    try {
      window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota / private mode errors safely
    }
  }
}

export const userProfileAdapter: UserProfileAdapter =
  new LocalUserProfileAdapter();
