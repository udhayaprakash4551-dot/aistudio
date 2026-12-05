export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserPreferences {
  theme: ThemePreference;
  defaultWorkspaceId: string | null;
  compactDocumentRows: boolean;
}

export interface User {
  id: string;
  displayName: string;
  email: string;
  role: 'owner' | 'editor' | 'viewer';
  authProvider: 'firebase' | 'local_session' | 'firebase_pending';
  createdAt: string;
  preferences: UserPreferences;
}
