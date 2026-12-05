import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import { EchoWorkspaceLoader } from '@/src/components/common/EchoWorkspaceLoader';
import { useAppContext } from '@/src/contexts/AppContext';
import { formatFirebaseAuthError } from '@/src/services/firebase/authService';
import { firebaseAuth } from '@/src/services/firebase/firebaseApp';

interface AuthGateProps {
  children: ReactNode;
}

type AuthViewMode = 'login' | 'signup' | 'forgot';

function formatEmailPasswordError(error: unknown, mode: AuthViewMode): string {
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please verify your credentials or sign in with Google.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/operation-not-allowed':
      return mode === 'signup'
        ? 'Email/password registration is not enabled in this Firebase project yet. Please use Sign in with Google or enable Email/Password in Firebase Console.'
        : 'Email/password sign-in is not enabled in this Firebase project yet. Please use Sign in with Google or enable Email/Password in Firebase Console.';
    case 'auth/too-many-requests':
      return 'Too many attempts detected. Please wait a moment before trying again, or reset your password.';
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication servers. Please check your connection.';
    default: {
      const details = formatFirebaseAuthError(error);
      return details.message || 'Authentication failed. Please try again.';
    }
  }
}

/**
 * Official 4-color Google "G" mark SVG
 */
function GoogleMulticolorGIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

/**
 * Top-right ECHO brand lockup for the authentication screen
 */
function EchoAuthTopRightBrand() {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="w-5 h-5 shrink-0 drop-shadow-[0_0_10px_rgba(155,122,255,0.45)]"
      >
        <defs>
          <linearGradient id="echo-auth-logo-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#C4B0FF" />
            <stop offset="100%" stopColor="#9B7AFF" />
          </linearGradient>
        </defs>
        <path
          d="M10.5 2.25C10.88 7.15 12.85 9.12 17.75 9.5C12.85 9.88 10.88 11.85 10.5 16.75C10.12 11.85 8.15 9.88 3.25 9.5C8.15 9.12 10.12 7.15 10.5 2.25Z"
          fill="url(#echo-auth-logo-grad)"
        />
        <path
          d="M18 13.25C18.22 15.85 19.15 16.78 21.75 17C19.15 17.22 18.22 18.15 18 20.75C17.78 18.15 16.85 17.22 14.25 17C16.85 16.78 17.78 15.85 18 13.25Z"
          fill="#9B7AFF"
          fillOpacity="0.85"
        />
      </svg>
      <span className="font-brand text-[19px] font-semibold tracking-[0.06em] text-white">
        ECHO
      </span>
    </div>
  );
}

/**
 * Right-panel 3D Document Intelligence & AI Visual Showcase
 */
function Echo3DIntelligenceScene() {
  return (
    <div className="relative w-full h-full min-h-[340px] lg:min-h-screen flex flex-col items-center justify-center overflow-hidden bg-[#07070B] border-t lg:border-t-0 lg:border-l border-white/[0.07] px-6 py-12 lg:p-14 select-none">
      {/* Ambient Radial Violet Lighting & Deep Space Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 52% 46%, rgba(155, 122, 255, 0.22) 0%, rgba(155, 122, 255, 0.07) 36%, rgba(5, 5, 5, 0) 72%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage:
            'radial-gradient(ellipse at center, black 35%, transparent 78%)',
        }}
      />

      {/* 3D Interactive Stage */}
      <div
        className="relative w-full max-w-[460px] aspect-square flex items-center justify-center"
        style={{ perspective: '1100px' }}
      >
        {/* Outer Glowing Violet Orbital Rings */}
        <svg
          viewBox="0 0 460 460"
          fill="none"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full echo-3d-ring pointer-events-none"
        >
          <defs>
            <linearGradient id="violet-ring-1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#9B7AFF" stopOpacity="0.75" />
              <stop offset="50%" stopColor="#9B7AFF" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#C4B0FF" stopOpacity="0.65" />
            </linearGradient>
            <linearGradient id="violet-ring-2" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#9B7AFF" stopOpacity="0.45" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#9B7AFF" stopOpacity="0.55" />
            </linearGradient>
            <filter id="violet-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Tilted 3D Elliptical Rings */}
          <ellipse
            cx="230"
            cy="236"
            rx="192"
            ry="76"
            transform="rotate(-18 230 236)"
            stroke="url(#violet-ring-1)"
            strokeWidth="1.75"
            filter="url(#violet-glow)"
          />
          <ellipse
            cx="230"
            cy="236"
            rx="154"
            ry="60"
            transform="rotate(22 230 236)"
            stroke="url(#violet-ring-2)"
            strokeWidth="1.25"
            strokeDasharray="6 6"
          />
          <ellipse
            cx="230"
            cy="236"
            rx="116"
            ry="44"
            transform="rotate(-18 230 236)"
            stroke="url(#violet-ring-1)"
            strokeWidth="1.2"
          />

          {/* Orbital Knowledge Nodes */}
          <circle cx="52" cy="182" r="4.5" fill="#9B7AFF" filter="url(#violet-glow)" />
          <circle cx="408" cy="286" r="5" fill="#C4B0FF" filter="url(#violet-glow)" />
          <circle cx="332" cy="166" r="3.5" fill="#9B7AFF" />
          <circle cx="122" cy="304" r="3.5" fill="#9B7AFF" />
        </svg>

        {/* Floor Shadow & Specular Reflection Plane */}
        <div
          aria-hidden="true"
          className="absolute bottom-[11%] w-[64%] h-10 rounded-full blur-2xl bg-[#9B7AFF]/25 pointer-events-none"
        />

        {/* Floating 3D Document Sheet 1 (Back-Left: Knowledge Graph & Lineage Sheet) */}
        <div
          aria-hidden="true"
          className="echo-3d-sheet-2 absolute left-[6%] top-[14%] w-44 sm:w-48 rounded-2xl bg-gradient-to-br from-white/[0.11] via-white/[0.04] to-transparent backdrop-blur-xl border border-white/[0.15] p-4 shadow-[0_24px_48px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.25)]"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-mono tracking-wider text-[#C4B0FF]">
              DOC_GRAPH.01
            </span>
            <span className="w-2 h-2 rounded-full bg-[#9B7AFF] shadow-[0_0_8px_#9B7AFF]" />
          </div>
          {/* Mini 3D Vector Graph inside glass sheet */}
          <svg viewBox="0 0 140 54" className="w-full h-12 mb-2.5">
            <path
              d="M12 40 L46 18 L88 32 L126 10"
              fill="none"
              stroke="#9B7AFF"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <circle cx="12" cy="40" r="3.5" fill="#E2D9FF" />
            <circle cx="46" cy="18" r="3.5" fill="#9B7AFF" />
            <circle cx="88" cy="32" r="3.5" fill="#9B7AFF" />
            <circle cx="126" cy="10" r="4" fill="#FFFFFF" />
          </svg>
          <div className="space-y-1.5">
            <div className="h-1.5 w-4/5 rounded-full bg-white/25" />
            <div className="h-1.5 w-3/5 rounded-full bg-[#9B7AFF]/45" />
          </div>
        </div>

        {/* Central 3D Glassmorphic Intelligence Core & Geometric Prism */}
        <div
          aria-hidden="true"
          className="echo-3d-core relative z-10 w-36 h-36 sm:w-40 sm:h-40 rounded-3xl bg-gradient-to-br from-[#1C1730]/90 via-[#0E0C18]/95 to-[#060609]/95 border border-[#9B7AFF]/45 shadow-[0_0_60px_rgba(155,122,255,0.28),0_25px_50px_rgba(0,0,0,0.85),inset_0_1px_2px_rgba(255,255,255,0.35)] flex items-center justify-center backdrop-blur-2xl"
        >
          {/* Inner Glass Ring */}
          <div className="absolute inset-3 rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent" />

          {/* 3D Isometric Prism & Sparkle Core SVG */}
          <svg
            viewBox="0 0 100 100"
            fill="none"
            className="relative z-10 w-20 h-20 drop-shadow-[0_0_16px_rgba(155,122,255,0.65)]"
          >
            <defs>
              <linearGradient id="core-prism-top" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#B69CFF" stopOpacity="0.75" />
              </linearGradient>
              <linearGradient id="core-prism-left" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#9B7AFF" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#4B3299" stopOpacity="0.65" />
              </linearGradient>
              <linearGradient id="core-prism-right" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#6D4AFF" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#1E1438" stopOpacity="0.9" />
              </linearGradient>
            </defs>
            {/* Isometric 3D Hexagonal Cube */}
            <polygon
              points="50,14 82,32 50,50 18,32"
              fill="url(#core-prism-top)"
            />
            <polygon
              points="18,32 50,50 50,86 18,68"
              fill="url(#core-prism-left)"
            />
            <polygon
              points="50,50 82,32 82,68 50,86"
              fill="url(#core-prism-right)"
            />
            {/* Specular Edges */}
            <polyline
              points="18,32 50,50 82,32"
              stroke="#FFFFFF"
              strokeWidth="1.2"
              strokeOpacity="0.7"
            />
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="86"
              stroke="#FFFFFF"
              strokeWidth="1.2"
              strokeOpacity="0.55"
            />
          </svg>
        </div>

        {/* Floating 3D Document Sheet 2 (Front-Right: Primary Document Synthesis Sheet) */}
        <div
          aria-hidden="true"
          className="echo-3d-sheet-1 absolute right-[5%] top-[18%] z-20 w-48 sm:w-52 rounded-2xl bg-gradient-to-br from-white/[0.14] via-white/[0.06] to-[#9B7AFF]/[0.08] backdrop-blur-2xl border border-white/[0.2] p-4 shadow-[0_28px_55px_rgba(0,0,0,0.85),0_0_30px_rgba(155,122,255,0.18),inset_0_1px_1px_rgba(255,255,255,0.35)]"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-[#9B7AFF]/25 border border-[#9B7AFF]/50 flex items-center justify-center text-[10px] font-mono font-semibold text-[#D6C7FF]">
                PDF
              </div>
              <span className="text-[11px] font-medium text-white/90 truncate">
                Strategic_Brief.pdf
              </span>
            </div>
          </div>
          <div className="space-y-2 mb-3">
            <div className="h-1.5 w-full rounded-full bg-white/30" />
            <div className="h-1.5 w-11/12 rounded-full bg-white/20" />
            <div className="h-1.5 w-4/5 rounded-full bg-[#9B7AFF]/60 shadow-[0_0_10px_rgba(155,122,255,0.5)]" />
            <div className="h-1.5 w-9/12 rounded-full bg-white/15" />
          </div>
          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-zinc-300">
            <span>RAG Indexed</span>
            <span className="text-[#B89EFF]">99.4% Grounded</span>
          </div>
        </div>

        {/* Floating 3D Document Sheet 3 (Bottom-Left: Premise & Decision Monitor Glass Card) */}
        <div
          aria-hidden="true"
          className="echo-3d-sheet-3 absolute left-[11%] bottom-[13%] z-20 w-48 sm:w-52 rounded-2xl bg-gradient-to-tr from-[#14121D]/90 via-white/[0.07] to-white/[0.12] backdrop-blur-xl border border-white/[0.16] p-3.5 shadow-[0_22px_45px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.22)]"
        >
          <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 mb-2">
            <span>DECISION_LINEAGE</span>
            <span className="text-[#9B7AFF]">VERIFIED</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#9B7AFF]/20 border border-[#9B7AFF]/40 flex items-center justify-center shrink-0">
              <div className="w-2.5 h-2.5 rounded-sm bg-[#9B7AFF] rotate-45 shadow-[0_0_10px_#9B7AFF]" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="h-1.5 w-11/12 rounded-full bg-white/30" />
              <div className="h-1.5 w-2/3 rounded-full bg-white/15" />
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Visual Caption at Bottom of Right Panel */}
      <div className="relative z-10 mt-4 lg:mt-6 text-center max-w-md space-y-1.5">
        <p className="font-display text-sm sm:text-base font-medium tracking-tight text-white/90">
          Multi-format document synthesis &amp; decision memory
        </p>
        <p className="text-xs text-zinc-400 leading-relaxed">
          Transform scattered archives into structured knowledge units, living
          entity graphs, and citation-backed executive briefs.
        </p>
      </div>
    </div>
  );
}

export function AuthGate({ children }: AuthGateProps) {
  const {
    authReady,
    isAuthenticated,
    isInitialLoading,
    workspaces,
    documents,
    authError,
    authErrorDetails,
    signInWithGoogle,
  } = useAppContext();

  const [mode, setMode] = useState<AuthViewMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [isFormSubmitting, setIsFormSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  // Track if the user was unauthenticated in this tab so we play a smooth login-to-home transition
  const sawUnauthenticatedRef = useRef(false);
  const [isEnteringWorkspace, setIsEnteringWorkspace] = useState(false);

  if (authReady && !isAuthenticated) {
    sawUnauthenticatedRef.current = true;
  }

  useEffect(() => {
    if (authReady && isAuthenticated && sawUnauthenticatedRef.current) {
      sawUnauthenticatedRef.current = false;
      setIsEnteringWorkspace(true);
      const timer = window.setTimeout(() => {
        setIsEnteringWorkspace(false);
      }, 320);
      return () => window.clearTimeout(timer);
    }
  }, [authReady, isAuthenticated]);

  const switchMode = (nextMode: AuthViewMode) => {
    setMode(nextMode);
    setLocalError(null);
    setResetSentEmail(null);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <Loader2
            className="w-4 h-4 animate-spin text-[#9B7AFF]"
            aria-hidden="true"
          />
          <span className="font-display tracking-tight">Connecting to ECHO...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const isBusy = isGoogleSubmitting || isFormSubmitting;
    const activeErrorMessage = localError || authError;

    const handleGoogleSignIn = async () => {
      setLocalError(null);
      setResetSentEmail(null);
      setIsGoogleSubmitting(true);
      try {
        await signInWithGoogle();
      } finally {
        setIsGoogleSubmitting(false);
      }
    };

    const handleEmailFormSubmit = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setLocalError(null);
      setResetSentEmail(null);

      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        setLocalError('Please enter your email address.');
        return;
      }

      if (mode === 'forgot') {
        setIsFormSubmitting(true);
        try {
          await sendPasswordResetEmail(firebaseAuth, trimmedEmail);
          setResetSentEmail(trimmedEmail);
        } catch (err) {
          setLocalError(formatEmailPasswordError(err, 'forgot'));
        } finally {
          setIsFormSubmitting(false);
        }
        return;
      }

      if (!password) {
        setLocalError('Please enter your password.');
        return;
      }

      if (mode === 'signup' && password.length < 6) {
        setLocalError('Password must be at least 6 characters long.');
        return;
      }

      setIsFormSubmitting(true);
      try {
        if (mode === 'signup') {
          const credential = await createUserWithEmailAndPassword(
            firebaseAuth,
            trimmedEmail,
            password
          );
          if (fullName.trim()) {
            await updateProfile(credential.user, {
              displayName: fullName.trim(),
            }).catch(() => undefined);
          }
        } else {
          await signInWithEmailAndPassword(
            firebaseAuth,
            trimmedEmail,
            password
          );
        }
      } catch (err) {
        setLocalError(formatEmailPasswordError(err, mode));
      } finally {
        setIsFormSubmitting(false);
      }
    };

    const handleForgotPasswordClick = () => {
      switchMode('forgot');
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
      <div className="relative min-h-screen w-full bg-[#050505] text-white flex flex-col lg:grid lg:grid-cols-2 selection:bg-[#9B7AFF]/30 selection:text-white overflow-x-hidden">
        {/* Top-Right ECHO Branding */}
        <header className="fixed top-5 right-6 z-30 px-3.5 py-1.5 rounded-full bg-[#0B0B10]/80 backdrop-blur-md border border-white/[0.08] shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
          <EchoAuthTopRightBrand />
        </header>

        {/* LEFT PANEL – Authentication Form */}
        <section
          aria-label="ECHO Authentication"
          className="relative z-10 flex flex-col justify-center items-center px-6 sm:px-12 lg:px-16 py-16 lg:py-12 min-h-[65vh] lg:min-h-screen bg-[#050505]"
        >
          {/* Subtle Top-Left Ambient Violet Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -left-28 w-80 h-80 rounded-full bg-[#9B7AFF]/10 blur-3xl"
          />

          <div
            key={mode}
            className="echo-page-transition relative w-full max-w-[410px] space-y-6"
          >
            {/* Heading & Subtitle */}
            <div className="space-y-2">
              <h1 className="font-brand text-3xl sm:text-[34px] font-semibold tracking-[-0.025em] text-white leading-tight">
                {mode === 'signup'
                  ? 'Create your ECHO account'
                  : mode === 'forgot'
                    ? 'Reset your password'
                    : 'Welcome to ECHO'}
              </h1>
              <p className="text-sm sm:text-[15px] text-zinc-400">
                {mode === 'forgot'
                  ? 'Enter your email address to receive a password reset link.'
                  : 'Your workspace. Your intelligence.'}
              </p>
            </div>

            {mode !== 'forgot' && (
              <>
                {/* Sign in with Google Button */}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full h-11 px-4 rounded-xl bg-[#111117] hover:bg-[#171720] border border-white/[0.12] hover:border-[#9B7AFF]/45 text-sm font-medium text-white flex items-center justify-center gap-3 shadow-[0_4px_20px_rgba(0,0,0,0.4)] transition-all duration-200 ease-in-out disabled:opacity-60 cursor-pointer"
                >
                  {isGoogleSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#9B7AFF]" />
                  ) : (
                    <GoogleMulticolorGIcon className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {isGoogleSubmitting
                      ? 'Connecting with Google...'
                      : 'Sign in with Google'}
                  </span>
                </button>

                {/* Clean OR Divider */}
                <div className="flex items-center gap-3.5">
                  <div className="h-px flex-1 bg-white/[0.08]" />
                  <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-zinc-500">
                    OR
                  </span>
                  <div className="h-px flex-1 bg-white/[0.08]" />
                </div>
              </>
            )}

            {/* Error Alert (including unauthorized domain diagnostic support) */}
            {activeErrorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-950/35 p-3.5 text-xs text-red-200 space-y-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="w-4 h-4 text-red-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold text-red-100">
                      {!localError && authErrorDetails?.title
                        ? authErrorDetails.title
                        : 'Authentication notice'}
                    </p>
                    <p className="leading-relaxed text-red-200/90">
                      {activeErrorMessage}
                    </p>
                  </div>
                </div>

                {!localError && authErrorDetails?.isUnauthorizedDomain && (
                  <div className="pt-2.5 border-t border-red-500/25 space-y-2">
                    {authErrorDetails.hostname && (
                      <div className="space-y-1">
                        <p className="font-medium text-red-100">
                          Current hostname to authorize:
                        </p>
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-black/50 border border-red-500/30 px-2.5 py-1.5">
                          <code className="font-mono text-[11px] text-white break-all">
                            {authErrorDetails.hostname}
                          </code>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyHostname(authErrorDetails.hostname)
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C4B0FF] hover:underline whitespace-nowrap shrink-0"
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
                    <p className="text-[11px] text-red-300/90">
                      Active Firebase project:{' '}
                      <code className="font-mono font-semibold">
                        {authErrorDetails.projectId}
                      </code>{' '}
                      · Auth domain:{' '}
                      <code className="font-mono">
                        {authErrorDetails.authDomain}
                      </code>
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Password Reset Success Notice */}
            {resetSentEmail && (
              <div
                role="status"
                className="rounded-xl border border-[#9B7AFF]/40 bg-[#9B7AFF]/10 p-3.5 text-xs text-zinc-200 flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-[#9B7AFF] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-medium text-white">Reset link dispatched</p>
                  <p className="text-zinc-300 leading-relaxed">
                    If an account exists for{' '}
                    <span className="font-mono text-white">{resetSentEmail}</span>
                    , a password reset link has been sent.
                  </p>
                </div>
              </div>
            )}

            {/* Email & Password Form */}
            <form onSubmit={(e) => void handleEmailFormSubmit(e)} className="space-y-4">
              {mode === 'signup' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="echo-auth-name"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <UserIcon
                      className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="echo-auth-name"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Mercer"
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0D0D13] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#9B7AFF] focus:ring-2 focus:ring-[#9B7AFF]/20 transition-all duration-200"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="echo-auth-email"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="echo-auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0D0D13] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#9B7AFF] focus:ring-2 focus:ring-[#9B7AFF]/20 transition-all duration-200"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="echo-auth-password"
                      className="block text-xs font-medium text-zinc-300"
                    >
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={handleForgotPasswordClick}
                        className="text-xs font-medium text-[#9B7AFF] hover:text-[#B59CFF] transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="echo-auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={
                        mode === 'signup' ? 'new-password' : 'current-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#0D0D13] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#9B7AFF] focus:ring-2 focus:ring-[#9B7AFF]/20 transition-all duration-200"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Prominent Violet Sign In / Submit Button */}
              <button
                type="submit"
                disabled={isBusy}
                className="w-full h-11 px-5 rounded-xl bg-[#9B7AFF] hover:bg-[#8B67FF] active:bg-[#7D56FF] text-[#050505] font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_0_28px_rgba(155,122,255,0.35)] hover:shadow-[0_0_36px_rgba(155,122,255,0.5)] transition-all duration-200 ease-in-out disabled:opacity-60 cursor-pointer"
              >
                {isFormSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#050505]" />
                    <span>
                      {mode === 'signup'
                        ? 'Creating account...'
                        : mode === 'forgot'
                          ? 'Sending reset link...'
                          : 'Signing in...'}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {mode === 'signup'
                        ? 'Create Account'
                        : mode === 'forgot'
                          ? 'Send Reset Link'
                          : 'Sign In'}
                    </span>
                    <ArrowRight className="w-4 h-4 stroke-[2.2]" />
                  </>
                )}
              </button>
            </form>

            {/* Mode Switch Footer (Login <-> Sign Up) */}
            <div className="pt-1 text-center text-xs text-zinc-400">
              {mode === 'login' && (
                <p>
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-[#9B7AFF] hover:text-[#B59CFF] transition-colors cursor-pointer"
                  >
                    Sign up
                  </button>
                </p>
              )}
              {mode === 'signup' && (
                <p>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-[#9B7AFF] hover:text-[#B59CFF] transition-colors cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              )}
              {mode === 'forgot' && (
                <p>
                  Remembered your password?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-[#9B7AFF] hover:text-[#B59CFF] transition-colors cursor-pointer"
                  >
                    Back to sign in
                  </button>
                </p>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT PANEL – 3D Visual Experience */}
        <section
          aria-label="ECHO 3D Document Intelligence Showcase"
          className="relative flex-1"
        >
          <Echo3DIntelligenceScene />
        </section>
      </div>
    );
  }

  const showWorkspaceLoaderOverlay =
    isEnteringWorkspace ||
    (isInitialLoading && workspaces.length === 0 && documents.length === 0);

  return (
    <div className="relative min-h-screen w-full">
      {showWorkspaceLoaderOverlay && (
        <EchoWorkspaceLoader message="Preparing your workspace..." overlay />
      )}
      <div className="echo-page-transition">{children}</div>
    </div>
  );
}
