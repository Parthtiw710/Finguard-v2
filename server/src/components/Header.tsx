import { useState, useEffect, useCallback } from 'react';
import { useGoogleLogin } from '@react-oauth/google';
import type { TokenResponse } from '@react-oauth/google';
import AuthModal from './AuthModal';
import {
  LogOut, X, AlertTriangle
} from 'lucide-react';
import { verifyGoogleSSO, logoutUser } from '../server/auth/auth-functions';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UserProfile {
  user_id: string;
  email: string;
  phone_number?: string;
  arcops_token: string;
  name?: string | null;
}

// ─── parseDetail util ─────────────────────────────────────────────────────────

const parseDetail = async (res: Response, fallback: string): Promise<string> => {
  try { const d = await res.json(); return d?.detail || fallback; } catch { return fallback; }
};

// ─── Session helpers ──────────────────────────────────────────────────────────

const TOKEN_KEY = 'arcops_token';
const PROFILE_KEY = 'arcops_profile';

export function saveSession(token: string, profile: Omit<UserProfile, 'arcops_token'>) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function loadSession(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(TOKEN_KEY);
  const raw = localStorage.getItem(PROFILE_KEY);
  if (!token || !raw) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (payload.exp && payload.exp * 1000 < Date.now()) { clearSession(); return null; }
    return { ...JSON.parse(raw), arcops_token: token };
  } catch { clearSession(); return null; }
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(PROFILE_KEY);
}

// ─── Session Expired Toast ────────────────────────────────────────────────────

const ExpiredToast: React.FC<{ onDismiss: () => void }> = ({ onDismiss }) => (
  <div style={{ position: 'fixed', bottom: 22, right: 22, zIndex: 3000, background: 'rgba(12,12,14,0.98)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 12, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 11, boxShadow: '0 16px 32px rgba(0,0,0,0.5)', animation: 'card-in 0.3s ease both' }}>
    <AlertTriangle size={17} color="#f87171" />
    <div>
      <div style={{ color: '#f4f4f5', fontWeight: 600, fontSize: 14 }}>Session expired</div>
      <div style={{ color: '#71717a', fontSize: 12 }}>Please sign in again.</div>
    </div>
    <button onClick={onDismiss} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#52525b', marginLeft: 6 }}>
      <X size={15} />
    </button>
  </div>
);

// ─── Header (main export) ─────────────────────────────────────────────────────

const Header: React.FC = () => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [pendingGoogle, setPendingGoogle] = useState<{ email: string; user_id: string } | null>(null);
  const [authInitialStep, setAuthInitialStep] = useState<'entry' | 'addName'>('entry');
  const [authAccessToken, setAuthAccessToken] = useState('');

  // Read pendingGoogle to prevent unused variable error
  useEffect(() => {
    if (pendingGoogle) {
      console.log('Pending Google sign in:', pendingGoogle.email);
    }
  }, [pendingGoogle]);

  // Restore session from localStorage persistently on mount (Client-side only)
  useEffect(() => {
    const saved = loadSession();
    if (saved) {
      setUser(saved);
    }
  }, []);

  // Open auth modal from landing page CTA event
  useEffect(() => {
    const openAuth = () => {
      setAuthInitialStep('entry');
      setAuthOpen(true);
    };
    window.addEventListener('arcops:open-auth', openAuth);
    return () => window.removeEventListener('arcops:open-auth', openAuth);
  }, []);

  const handleUnauthorized = useCallback(() => {
    setUser(null); setSessionExpired(true);
  }, []);

  // Handle session-expired event from anywhere in the app
  useEffect(() => {
    const handleExpired = () => handleUnauthorized();
    window.addEventListener('arcops:session-expired', handleExpired);
    return () => window.removeEventListener('arcops:session-expired', handleExpired);
  }, [handleUnauthorized]);

  const handleLoginSuccess = useCallback((token: string, profile: Omit<UserProfile, 'arcops_token'>) => {
    saveSession(token, profile);
    setUser({ ...profile, arcops_token: token });
    setAuthOpen(false);
    setPendingGoogle(null);
  }, []);

   const handleLogout = useCallback(async () => {
    try { await logoutUser(); } catch { /**/ }
    clearSession();
    setUser(null);
  }, []);

  // Google OAuth
  const googleLogin = useGoogleLogin({
    onSuccess: async (tokenResponse: TokenResponse) => {
      try {
        const data = await verifyGoogleSSO({ data: { access_token: tokenResponse.access_token } });
        if (data.status === 'active') {
          handleLoginSuccess(data.access_token!, { user_id: data.user_id, email: data.email, name: data.name });
          if (data.needsName) {
            setAuthAccessToken(data.access_token!);
            setAuthInitialStep('addName');
            setAuthOpen(true);
          }
        }
      } catch (e) { console.error('Google login error:', e); }
    },
    onError: (e) => console.error('Google OAuth error:', e),
  });


  return (
    <>
      <style>{`
        @keyframes card-in { from{opacity:0;transform:scale(0.95) translateY(8px)} to{opacity:1;transform:scale(1) translateY(0)} }
        @keyframes spin     { to{transform:rotate(360deg)} }
      `}</style>

      {/* ── Nav bar ── */}
      <div style={{ position: 'fixed', top: 18, left: '50%', transform: 'translateX(-50%)', width: '98%', maxWidth: 1180, height: 80, background: 'rgba(9,9,11,0.25)', backdropFilter: 'blur(11px)', border: '0.05px solid rgba(109,40,217,0.2)', borderRadius: 999, boxShadow: '0 4px 9px rgba(0,0,0,0.25)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 18px 0 22px' }}>

        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: 'linear-gradient(135deg,#6d28d9,#3b0764)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img src="/logo.png" alt="ArcOps" style={{ width: 22, height: 22 }} />
          </div>
          <span style={{ fontWeight: 800, fontSize: 18, color: '#f4f4f5', letterSpacing: '-0.02em' }}>Finguard by ArcOps</span>
        </div>

        {/* Right side */}
        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Profile pill (avatar icon removed) */}
            <div
              style={{ display: 'flex', alignItems: 'center', background: 'rgba(24,24,27,0.9)', border: '1px solid rgba(63,63,70,0.55)', borderRadius: 999, padding: '8px 16px' }}
            >
              {/* Name or Email */}
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#f4f4f5', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.name || user.email}
                </div>
              </div>
            </div>

            {/* Sign Out Button (just outside on the right) */}
            <button
              onClick={handleLogout}
              title="Sign Out"
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                background: 'rgba(24,24,27,0.9)',
                border: '1px solid rgba(239,68,68,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#f87171',
                transition: 'all 0.2s ease',
                outline: 'none'
              }}
              onMouseOver={e => {
                e.currentTarget.style.borderColor = 'rgba(239,68,68,0.5)';
                e.currentTarget.style.background = 'rgba(239,68,68,0.08)';
              }}
              onMouseOut={e => {
                e.currentTarget.style.borderColor = 'rgba(239,68,68,0.2)';
                e.currentTarget.style.background = 'rgba(24,24,27,0.9)';
              }}
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setAuthOpen(true)}
            style={{ padding: '9px 22px', borderRadius: 999, border: 'none', cursor: 'pointer', background: 'linear-gradient(135deg,#6d28d9,#3b0764)', color: '#ffffff', fontWeight: 700, fontSize: 14, fontFamily: 'inherit', boxShadow: '0 0 18px rgba(109,40,217,0.28)', transition: 'transform 0.2s' }}
            onMouseOver={e => (e.currentTarget.style.transform = 'scale(1.04)')}
            onMouseOut={e => (e.currentTarget.style.transform = 'scale(1)')}
          >
            Sign In
          </button>
        )}
      </div>

      {/* ── Auth Modal ── */}
      {authOpen && (
        <AuthModal
          isOpen={authOpen}
          onClose={() => { setAuthOpen(false); setPendingGoogle(null); setAuthInitialStep('entry'); }}
          initialStep={authInitialStep}
          propAccessToken={authAccessToken}

          onGoogleSSO={async () => { googleLogin(); }}

          onLoginSendEmailOtp={async (email) => {
            const res = await fetch('/api/auth/send-email-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
            if (!res.ok) throw new Error(await parseDetail(res, 'Failed to send OTP'));
          }}
          onLoginVerifyEmailOtp={async (email, otp) => {
            const res = await fetch('/api/auth/verify-email-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, otp }), credentials: 'include' });
            if (!res.ok) throw new Error(await parseDetail(res, 'Failed to verify OTP'));
            const data = await res.json();
            if (data.status === 'active') {
              handleLoginSuccess(data.access_token, {
                user_id: data.user_id,
                email,
                phone_number: data.profile?.phone_number,
                name: data.name
              });
            }
            return data;
          }}
          onNameUpdated={(newName) => {
            setUser(prev => {
              if (!prev) return null;
              const updated = { ...prev, name: newName };
              saveSession(prev.arcops_token, updated);
              return updated;
            });
          }}
        />
      )}

      {/* ── Session expired toast ── */}
      {sessionExpired && (
        <ExpiredToast onDismiss={() => { setSessionExpired(false); setAuthOpen(true); }} />
      )}
    </>
  );
};

export default Header;