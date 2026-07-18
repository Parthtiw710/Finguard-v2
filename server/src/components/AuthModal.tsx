import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X, Mail, ArrowRight, CheckCircle2, Loader2,
  RefreshCw, ChevronLeft
} from 'lucide-react';
import { updateUserName } from '../server/auth/auth-functions';

/* ─── Types ─── */
type LoginStep = 'entry' | 'otp' | 'done' | 'addName';

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Called when Google SSO button is clicked — parent handles OAuth flow */
  onGoogleSSO?: () => void;

  /* ── Email OTP (bifunctional — login or register) ── */
  onLoginSendEmailOtp?: (email: string) => Promise<void>;
  onLoginVerifyEmailOtp?: (
    email: string,
    otp: string
  ) => Promise<{
    status: 'active' | 'incomplete';
    access_token: string;
    refresh_token?: string;
    user_id?: string;
    next_step?: string;
    profile?: Record<string, unknown>;
    needsName?: boolean;
    name?: string | null;
  }>;

  /* ── Name onboarding ── */
  initialStep?: LoginStep;
  propAccessToken?: string;
  onNameUpdated?: (name: string) => void;
}

/* ─── OTP input boxes ─── */
const OtpInput: React.FC<{ value: string; onChange: (v: string) => void; disabled?: boolean }> = ({ value, onChange, disabled }) => {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(6, ' ').split('');

  const handleKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      const next = value.slice(0, i === 0 ? 0 : i - 1) + ' ' + value.slice(i + 1);
      onChange(next.replace(/ +$/, ''));
      if (i > 0) inputs.current[i - 1]?.focus();
    }
  };
  const handleChange = (i: number, v: string) => {
    const ch = v.replace(/\D/, '');
    if (!ch) return;
    const arr = value.padEnd(6, '').split('');
    arr[i] = ch[0];
    onChange(arr.join('').replace(/ /g, ''));
    if (i < 5) inputs.current[i + 1]?.focus();
  };

  return (
    <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={el => { inputs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          maxLength={1}
          disabled={disabled}
          value={digits[i]?.trim() || ''}
          onChange={e => handleChange(i, e.target.value)}
          onKeyDown={e => handleKey(i, e)}
          onFocus={() => inputs.current[i]?.select()}
          style={{
            width: 48, height: 56, borderRadius: 12, textAlign: 'center',
            fontSize: 22, fontWeight: 700,
            background: 'rgba(24,24,27,0.9)',
            border: `1.5px solid ${digits[i]?.trim() ? 'rgba(139,92,246,0.6)' : 'rgba(63,63,70,0.7)'}`,
            color: '#f4f4f5', outline: 'none', transition: 'border-color 0.2s',
            fontFamily: "'JetBrains Mono', monospace",
          }}
        />
      ))}
    </div>
  );
};

/* ─── Floating label input ─── */
const FInput: React.FC<{
  label: string; type?: string; value: string;
  onChange: (v: string) => void; icon?: React.ReactNode; disabled?: boolean;
}> = ({ label, type = 'text', value, onChange, icon, disabled }) => (
  <div style={{ position: 'relative', width: '100%' }}>
    {icon && (
      <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#52525b', display: 'flex', alignItems: 'center', zIndex: 1 }}>
        {icon}
      </span>
    )}
    <input
      type={type}
      placeholder={label}
      value={value}
      disabled={disabled}
      onChange={e => onChange(e.target.value)}
      style={{
        width: '100%', padding: `14px 14px 14px ${icon ? '44px' : '14px'}`,
        background: 'rgba(24,24,27,0.8)',
        border: '1.5px solid rgba(63,63,70,0.7)',
        borderRadius: 12, color: '#f4f4f5', fontSize: 16,
        fontFamily: 'inherit', outline: 'none', transition: 'border-color 0.2s',
        boxSizing: 'border-box', opacity: disabled ? 0.6 : 1,
      }}
      onFocus={e => { if (!disabled) e.target.style.borderColor = 'rgba(139,92,246,0.6)'; }}
      onBlur={e => (e.target.style.borderColor = 'rgba(63,63,70,0.7)')}
    />
  </div>
);

/* ─── Send OTP row ─── */
const SendOtpRow: React.FC<{
  label?: string; sent: boolean; loading: boolean; onSend: () => void; cooldown: number;
}> = ({ label = 'Send OTP', sent, loading, onSend, cooldown }) => (
  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -4 }}>
    {cooldown > 0 ? (
      <span style={{ fontSize: 13, color: '#52525b' }}>Resend in {cooldown}s</span>
    ) : (
      <button
        onClick={onSend}
        disabled={loading}
        style={{
          background: 'none', border: 'none', cursor: loading ? 'default' : 'pointer',
          color: sent ? '#c084fc' : '#a1a1aa', fontSize: 14, fontWeight: 600,
          textDecoration: 'underline', textUnderlineOffset: 3, fontFamily: 'inherit',
          display: 'flex', alignItems: 'center', gap: 5, padding: 0,
        }}
      >
        {loading
          ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
          : <RefreshCw size={13} />}
        {sent ? 'Resend OTP' : label}
      </button>
    )}
  </div>
);

/* ─── Primary button ─── */
const PBtn: React.FC<{
  children: React.ReactNode; onClick?: () => void;
  loading?: boolean; disabled?: boolean; style?: React.CSSProperties;
}> = ({ children, onClick, loading, disabled, style }) => (
  <button
    onClick={onClick}
    disabled={disabled || loading}
    style={{
      width: '100%', padding: '15px', borderRadius: 12, border: 'none',
      background: disabled || loading ? 'rgba(59,7,100,0.35)' : 'linear-gradient(135deg,#6d28d9,#3b0764)',
      color: '#ffffff', fontWeight: 700, fontSize: 17,
      cursor: disabled || loading ? 'default' : 'pointer',
      fontFamily: 'inherit', display: 'flex', alignItems: 'center',
      justifyContent: 'center', gap: 8, transition: 'all 0.2s',
      boxShadow: disabled || loading ? 'none' : '0 0 24px rgba(59,7,100,0.4)',
      ...style,
    }}
  >
    {loading ? <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> : children}
  </button>
);

/* ─── Divider ─── */
const OrDivider = () => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '4px 0' }}>
    <div style={{ flex: 1, height: 1, background: 'rgba(63,63,70,0.5)' }} />
    <span style={{ fontSize: 13, color: '#52525b', fontWeight: 500 }}>OR</span>
    <div style={{ flex: 1, height: 1, background: 'rgba(63,63,70,0.5)' }} />
  </div>
);

/* ─── Error banner ─── */
const ErrBanner: React.FC<{ msg: string }> = ({ msg }) => (
  <div style={{ color: '#ef4444', fontSize: 13, padding: '10px 12px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8 }}>
    {msg}
  </div>
);

/* ════════════════════════ MAIN MODAL ════════════════════════ */
const AuthModal: React.FC<AuthModalProps> = ({
  isOpen, onClose, onGoogleSSO,
  onLoginSendEmailOtp, onLoginVerifyEmailOtp,
  initialStep, propAccessToken, onNameUpdated
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);

  /* ── STATE ── */
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<LoginStep>('entry');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [accessToken, setAccessToken] = useState('');
  const [error, setError] = useState('');
  const [nameVal, setNameVal] = useState('');

  /* React to initialStep */
  useEffect(() => {
    if (isOpen && initialStep) {
      setStep(initialStep);
    }
  }, [isOpen, initialStep]);

  /* cooldown timer */
  const startCooldown = () => {
    setCooldown(30);
    const t = setInterval(() => setCooldown(p => {
      if (p <= 1) { clearInterval(t); return 0; }
      return p - 1;
    }), 1000);
  };

  /* reset on close */
  const resetAll = useCallback(() => {
    setEmail(''); setOtp('');
    setStep(initialStep || 'entry'); setSent(false); setCooldown(0);
    setAccessToken(''); setError(''); setNameVal('');
  }, [initialStep]);

  useEffect(() => { if (!isOpen) resetAll(); }, [isOpen, resetAll]);

  /* close on overlay click */
  const onOverlayClick = (e: React.MouseEvent) => {
    if (e.target === overlayRef.current && (step === 'entry' || step === 'addName' || step === 'done')) onClose();
  };

  /* ESC key */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (step === 'entry' || step === 'addName' || step === 'done')) onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, step]);

  /* Auto close modal when step is 'done' */
  useEffect(() => {
    if (step === 'done' && isOpen) {
      const timer = setTimeout(() => {
        onClose();
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [step, isOpen, onClose]);

  /* ── HANDLERS ── */
  const handleSendOtp = useCallback(async () => {
    setLoading(true); setError('');
    try {
      await onLoginSendEmailOtp?.(email);
      setSent(true); setStep('otp'); startCooldown();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send OTP. Try again.');
    }
    setLoading(false);
  }, [email, onLoginSendEmailOtp]);

  const handleVerifyOtp = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await onLoginVerifyEmailOtp?.(email, otp);
      if (!res) throw new Error('No response from server');
      setAccessToken(res.access_token);

      if (res.needsName) {
        setStep('addName');
      } else {
        setStep('done');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid or expired OTP. Try again.');
    }
    setLoading(false);
  }, [email, otp, onLoginVerifyEmailOtp]);

  const handleSaveName = useCallback(async () => {
    if (!nameVal.trim()) {
      setError('Name is required');
      return;
    }
    setLoading(true); setError('');
    try {
      const token = accessToken || propAccessToken;
      if (!token) throw new Error('No active session token');

      const data = await updateUserName({ data: { name: nameVal, token } });
      onNameUpdated?.(data.name);
      setStep('done');
    } catch (e: any) {
      setError(e.message || 'Failed to update name. Try again.');
    }
    setLoading(false);
  }, [nameVal, accessToken, propAccessToken, onNameUpdated]);

  if (!isOpen) return null;

  return (
    <div
      ref={overlayRef}
      onClick={onOverlayClick}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.75)',
        backdropFilter: 'blur(14px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 20,
        animation: 'modal-in 0.25s ease both',
      }}
    >
      <style>{`
        @keyframes modal-in { from { opacity:0; } to { opacity:1; } }
        @keyframes card-in  { from { opacity:0; transform: scale(0.94) translateY(20px); } to { opacity:1; transform: scale(1) translateY(0); } }
        @keyframes spin      { to { transform: rotate(360deg); } }
        @keyframes otp-in    { from { opacity:0; transform: translateY(12px); } to { opacity:1; transform: translateY(0); } }
        .otp-reveal { animation: otp-in 0.35s ease both; }
      `}</style>

      {/* Card */}
      <div style={{
        background: 'rgba(12,12,14,0.97)',
        border: '1px solid rgba(39,39,42,0.8)',
        borderRadius: 24,
        width: '100%', maxWidth: 440,
        padding: '36px 36px 32px',
        boxShadow: '0 48px 96px rgba(0,0,0,0.6), 0 0 0 1px rgba(59,7,100,0.1)',
        position: 'relative',
        animation: 'card-in 0.3s cubic-bezier(0.34,1.56,0.64,1) both',
        maxHeight: '90vh',
        overflowY: 'auto',
      }}>
        {/* Glow top edge */}
        <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: '55%', height: 1, background: 'linear-gradient(90deg,transparent,rgba(139,92,246,0.5),transparent)' }} />

        {/* Header */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, transform: 'translateX(-16px)' }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg,#6d28d9,#3b0764)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <img src="/logo.png" alt="ArcOps" style={{ width: 24, height: 24 }} />
            </div>
            <span style={{ fontWeight: 800, fontSize: 26, color: '#f4f4f5', letterSpacing: '-0.02em' }}>Continue to ArcOps</span>
          </div>
          <button
            onClick={(step === 'entry' || step === 'addName' || step === 'done') ? onClose : undefined}
            style={{ position: 'absolute', right: 0, background: 'none', border: 'none', cursor: (step === 'entry' || step === 'addName' || step === 'done') ? 'pointer' : 'not-allowed', color: '#52525b', padding: 4, display: 'flex', alignItems: 'center', borderRadius: 8, opacity: (step === 'entry' || step === 'addName' || step === 'done') ? 1 : 0.4 }}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* ── ADD NAME ── */}
          {step === 'addName' && (
            <>
              <div>
                <p style={{ fontSize: 20, fontWeight: 800, color: '#f4f4f5', letterSpacing: '-0.03em' }}>Welcome to FinGuard</p>
                <p style={{ fontSize: 14, color: '#71717a', marginTop: 4 }}>Please enter your name to complete your profile.</p>
              </div>
              <FInput label="Your Name (e.g. Parth Tiwari)" type="text" value={nameVal} onChange={setNameVal} disabled={loading} />
              {error && <ErrBanner msg={error} />}
              <PBtn onClick={handleSaveName} loading={loading} disabled={!nameVal.trim() || loading}>
                Save & Continue <ArrowRight size={16} />
              </PBtn>
            </>
          )}

          {/* ── DONE ── */}
          {step === 'done' && (
            <div style={{ textAlign: 'center', padding: '16px 0 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
              <CheckCircle2 size={52} style={{ color: '#c084fc' }} />
              <div>
                <p style={{ fontSize: 20, fontWeight: 700, color: '#f4f4f5' }}>You're in!</p>
                <p style={{ fontSize: 15, color: '#71717a', marginTop: 6 }}>Welcome to ArcOps.</p>
              </div>
              <PBtn onClick={onClose} style={{ marginTop: 8 }}>
                Get Started
              </PBtn>
            </div>
          )}

          {/* ── ENTRY / OTP ── */}
          {(step === 'entry' || step === 'otp') && (
            <>
              {/* Google SSO */}
              <button
                onClick={() => onGoogleSSO?.()}
                style={{ width: '100%', padding: '14px', borderRadius: 12, border: '1px solid rgba(63,63,70,0.6)', background: 'rgba(24,24,27,0.8)', color: '#e4e4e7', fontWeight: 600, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
              >
                <img width="26" height="26" src="/google.png" alt="Google" />
                Continue with Google
              </button>

              <OrDivider />

              {/* Email input */}
              <FInput
                label="Email address"
                type="email"
                value={email}
                onChange={setEmail}
                icon={<Mail size={16} />}
                disabled={step === 'otp'}
              />
              {error && step === 'entry' && <ErrBanner msg={error} />}

              {step === 'entry' && (
                <PBtn onClick={handleSendOtp} loading={loading} disabled={!email || loading}>
                  Continue with Email <ArrowRight size={16} />
                </PBtn>
              )}

              {/* OTP box */}
              {step === 'otp' && (
                <div className="otp-reveal" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <button onClick={() => { setStep('entry'); setOtp(''); setError(''); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#71717a', fontSize: 13, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <ChevronLeft size={14} /> Change email
                    </button>
                    <SendOtpRow sent={sent} loading={loading} cooldown={cooldown} onSend={handleSendOtp} />
                  </div>
                  <OtpInput value={otp} onChange={setOtp} />
                  {error && <ErrBanner msg={error} />}
                  <p style={{ fontSize: 13, color: '#52525b', textAlign: 'center' }}>OTP sent to <strong style={{ color: '#a1a1aa' }}>{email}</strong></p>
                  <PBtn onClick={handleVerifyOtp} loading={loading} disabled={otp.length < 6 || loading}>
                    Verify & Continue <ArrowRight size={16} />
                  </PBtn>
                </div>
              )}
            </>
          )}

        </div>

        {/* Footer */}
        <p style={{ fontSize: 13, color: '#3f3f46', textAlign: 'center', marginTop: 24, lineHeight: 1.6 }}>
          By continuing you agree to ArcOps{' '}
          <a href="#" style={{ color: '#52525b', textDecoration: 'underline' }}>Terms</a> &amp;{' '}
          <a href="#" style={{ color: '#52525b', textDecoration: 'underline' }}>Privacy</a>.
        </p>
      </div>
    </div>
  );
};

export default AuthModal;