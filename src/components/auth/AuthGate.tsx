import { useState, type ReactNode } from 'react';
import { Loader2, LogIn, ShieldCheck } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { useAppContext } from '@/src/contexts/AppContext';

interface AuthGateProps {
  children: ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const { authReady, isAuthenticated, authError, signInWithGoogle } =
    useAppContext();
  const [isSigningIn, setIsSigningIn] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" aria-hidden="true" />
          <span>Connecting to Knowly AI...</span>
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
              className="text-blue-600 dark:text-blue-500 shrink-0"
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
            <span className="font-semibold text-lg tracking-tight">
              Knowly AI
            </span>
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
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {authError}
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
