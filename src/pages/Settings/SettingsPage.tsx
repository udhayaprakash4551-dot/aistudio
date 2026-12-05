import { useEffect, useState } from 'react';
import { APP_CONFIG } from '@/src/config/app';
import { isFirebaseConfigured } from '@/src/config/firebase';
import { SUPPORTED_FORMAT_SUMMARY } from '@/src/constants/fileTypes';
import { useAppContext } from '@/src/contexts/AppContext';
import { geminiClientService } from '@/src/services/gemini/geminiClientService';
import type { AIServiceStatus, ThemePreference } from '@/src/types';

export function SettingsPage() {
  const { user, workspaces, updatePreferences, notify } = useAppContext();
  const [aiStatus, setAiStatus] = useState<AIServiceStatus | null>(null);

  useEffect(() => {
    geminiClientService
      .getCapabilitiesStatus()
      .then(setAiStatus)
      .catch(() => {
        setAiStatus(null);
      });
  }, []);

  const handleThemeChange = (theme: ThemePreference) => {
    updatePreferences({ theme });
    notify(`Theme preference set to ${theme}.`, 'info');
  };

  const firebaseReady = isFirebaseConfigured();

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Manage local interface preferences and inspect platform architecture
          boundaries. Server credentials are managed exclusively through
          environment variables.
        </p>
      </div>

      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
        <div className="p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Interface preferences
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Stored locally in this browser until cloud user profiles are enabled
            with Firebase Authentication.
          </p>

          <div className="mt-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Appearance
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Choose light, dark, or match your operating system theme.
                </p>
              </div>
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {(['light', 'dark', 'system'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handleThemeChange(option)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                      user.preferences.theme === option
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="settings-default-ws"
                  className="text-sm font-medium text-slate-900 dark:text-slate-100"
                >
                  Default workspace
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pre-selected workspace when uploading new documents.
                </p>
              </div>
              <select
                id="settings-default-ws"
                value={user.preferences.defaultWorkspaceId ?? ''}
                onChange={(event) => {
                  const nextId = event.target.value || null;
                  updatePreferences({ defaultWorkspaceId: nextId });
                  notify('Saved default workspace preference.', 'success');
                }}
                className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 min-w-[180px]"
              >
                <option value="">First available workspace</option>
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Compact document rows
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Increase table density in the Documents Library.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Toggle compact document rows"
                checked={user.preferences.compactDocumentRows}
                onChange={(event) =>
                  updatePreferences({
                    compactDocumentRows: event.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600"
              />
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Platform architecture readiness
          </h2>
          <dl className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-slate-500 dark:text-slate-400">
                Authenticated account
              </dt>
              <dd className="text-xs text-slate-700 dark:text-slate-300">
                {user.email || user.displayName}
              </dd>
            </div>
            <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-slate-500 dark:text-slate-400">
                Maximum upload size
              </dt>
              <dd className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                {APP_CONFIG.maxFileSizeMb} MB per file
              </dd>
            </div>
            <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-slate-500 dark:text-slate-400">
                Validated formats
              </dt>
              <dd className="text-xs text-slate-700 dark:text-slate-300 sm:text-right">
                {SUPPORTED_FORMAT_SUMMARY.join(' · ')}
              </dd>
            </div>
            <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-slate-500 dark:text-slate-400">
                Database &amp; authentication
              </dt>
              <dd className="text-xs text-slate-700 dark:text-slate-300">
                {firebaseReady
                  ? 'Firebase Auth & Cloud Firestore active (owner-scoped rules enforced)'
                  : 'Firebase configuration missing'}
              </dd>
            </div>
            <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-slate-500 dark:text-slate-400">
                Document &amp; file storage
              </dt>
              <dd className="text-xs text-slate-700 dark:text-slate-300">
                Original files stored separately from extracted content blocks
              </dd>
            </div>
            <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-slate-500 dark:text-slate-400">
                Gemini server service layer
              </dt>
              <dd className="text-xs text-slate-700 dark:text-slate-300">
                {aiStatus
                  ? aiStatus.apiKeyConfigured
                    ? aiStatus.ragPipelineImplemented
                      ? `Active · Model: ${aiStatus.defaultModel} · Semantic RAG (${aiStatus.embeddingModel ?? 'gemini-embedding-2'})`
                      : `Active · Model: ${aiStatus.defaultModel}`
                    : 'Server AI service currently unavailable'
                  : 'Checking server endpoint...'}
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
