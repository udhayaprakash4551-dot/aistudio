import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { useAppContext } from '@/src/contexts/AppContext';

interface AuthGateProps {
  children: ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const {
    authReady,
    isAuthenticated,
    authError,
    authErrorDetails,
    signInWithGoogle,
  } = useAppContext();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <Loader2
            className="w-4 h-4 animate-spin text-slate-900 dark:text-slate-100"
            aria-hidden="true"
          />
          <span>Connecting to Echo...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const handleSignIn = async () => {
      setIsSigningIn(true);
      try {
        await signInWithGoogle();
      } finally {
        setIsSigningIn(false);
      }
    };

    const handleCopyHostname = async (hostname: string) => {
      if (!hostname || !navigator.clipboard) return;
      try {
        await navigator.clipboard.writeText(hostname);
        setCopiedHost(true);
        window.setTimeout(() => setCopiedHost(false), 2000);
      } catch {
        // Ignore clipboard errors in restricted frames
      }
    };

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 shadow-sm space-y-6">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100">
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-slate-900 dark:text-slate-100 shrink-0"
            >
              <rect
                x="3"
                y="3"
                width="18"
                height="18"
                rx="4"
                stroke="currentColor"
                strokeWidth="1.75"
              />
              <path
                d="M8 8.5H16M8 12H13.5M8 15.5H11.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
            <span className="font-bold text-lg tracking-tight">Echo</span>
          </div>

          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Sign in to your knowledge workspace
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Sign in with Google to securely upload documents, run structured
              content extraction, and persist your library across sessions.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3.5 text-xs text-red-800 dark:text-red-200 space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-red-900 dark:text-red-100">
                    {authErrorDetails?.title || 'Sign-in error'}
                  </p>
                  <p className="leading-relaxed">{authError}</p>
                </div>
              </div>

              {authErrorDetails?.isUnauthorizedDomain && (
                <div className="pt-2 border-t border-red-200/80 dark:border-red-900/50 space-y-2">
                  {authErrorDetails.hostname && (
                    <div className="space-y-1">
                      <p className="font-medium text-red-900 dark:text-red-100">
                        Current hostname to authorize:
                      </p>
                      <div className="flex items-center justify-between gap-2 rounded-md bg-white/80 dark:bg-slate-950/60 border border-red-200 dark:border-red-900/50 px-2.5 py-1.5">
                        <code className="font-mono text-[11px] text-slate-900 dark:text-slate-100 break-all">
                          {authErrorDetails.hostname}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyHostname(authErrorDetails.hostname)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-900 dark:text-slate-100 hover:underline whitespace-nowrap shrink-0"
                        >
                          {copiedHost ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-red-700 dark:text-red-300">
                    Active Firebase project:{' '}
                    <code className="font-mono font-semibold">
                      {authErrorDetails.projectId}
                    </code>{' '}
                    · Auth domain:{' '}
                    <code className="font-mono">
                      {authErrorDetails.authDomain}
                    </code>
                  </p>

                  {authErrorDetails.configSource ===
                    'firebase-applet-config.json' && (
                    <p className="text-[11px] text-red-800 dark:text-red-200 leading-relaxed">
                      <strong>Why this happens if you already added the domain:</strong>{' '}
                      This build is using the bundled Firebase project{' '}
                      <code className="font-mono font-semibold">
                        {authErrorDetails.projectId}
                      </code>{' '}
                      because{' '}
                      <code className="font-mono">
                        {authErrorDetails.missingEnvVars.join(', ') ||
                          'VITE_FIREBASE_*'}
                      </code>{' '}
                      were not set at build time. If you added{' '}
                      <code className="font-mono">
                        {authErrorDetails.hostname}
                      </code>{' '}
                      to <code className="font-mono">project-echo-3c86f</code>,
                      either set all 4 <code className="font-mono">VITE_FIREBASE_*</code>{' '}
                      environment variables in Vercel and redeploy, or authorize{' '}
                      <code className="font-mono">
                        {authErrorDetails.hostname}
                      </code>{' '}
                      inside Firebase project{' '}
                      <code className="font-mono font-semibold">
                        {authErrorDetails.projectId}
                      </code>
                      .
                    </p>
                  )}

                  <p className="text-[11px] text-red-700 dark:text-red-300 leading-relaxed">
                    Add this hostname in{' '}
                    <strong>
                      Firebase Console → Authentication → Settings → Authorized
                      domains → Add domain
                    </strong>
                    , then retry sign-in.
                  </p>
                </div>
              )}
            </div>
          )}

          <Button
            variant="primary"
            size="md"
            icon={
              isSigningIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )
            }
            disabled={isSigningIn}
            onClick={() => void handleSignIn()}
            className="w-full"
          >
            {isSigningIn ? 'Signing in...' : 'Continue with Google'}
          </Button>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck
              className="w-4 h-4 text-slate-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              Documents, workspaces, and extracted content are isolated to your
              authenticated account with Firebase security rules.
            </span>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

