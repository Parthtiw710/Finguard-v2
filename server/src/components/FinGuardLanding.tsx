import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { AlertCircle, Zap } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

/* ─── Inline Particle Canvas (merged) ─── */
interface Particle { x: number; y: number; vx: number; vy: number; radius: number; alpha: number }

const ParticleLayer: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const mouse = { x: -9999, y: -9999 };
    let raf = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = document.documentElement.scrollHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = Array.from({ length: 80 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      radius: Math.random() * 1.4 + 0.4,
      alpha: Math.random() * 0.4 + 0.1,
    }));

    const onMove = (e: MouseEvent) => { mouse.x = e.clientX; mouse.y = e.clientY + window.scrollY; };
    window.addEventListener('mousemove', onMove);

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - mouse.x, dy = p.y - mouse.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 110) { const f = (110 - d) / 110 * 0.55; p.vx += (dx / d) * f; p.vy += (dy / d) * f; }
        p.vx *= 0.97; p.vy *= 0.97;
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = canvas.width; if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height; if (p.y > canvas.height) p.y = 0;

        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#3f3f46'; ctx.globalAlpha = p.alpha; ctx.fill(); ctx.globalAlpha = 1;

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const ddx = p.x - q.x, ddy = p.y - q.y, dd = Math.sqrt(ddx * ddx + ddy * ddy);
          if (dd < 95) {
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = '#27272a'; ctx.globalAlpha = (1 - dd / 95) * 0.28; ctx.lineWidth = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { window.removeEventListener('resize', resize); window.removeEventListener('mousemove', onMove); cancelAnimationFrame(raf); };
  }, []);

  return <canvas ref={canvasRef} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }} />;
};

/* ─── Data ─── */
const stages = [
  {
    title: 'Cloud SDK Telemetry',
    subtitle: 'Keyless AWS & GCP Ingestion',
    files: ['src/server/providers/aws.server.ts', 'src/server/providers/gcp.server.ts'],
    tech: ['AWS SDK', 'GCP Cloud API', 'OIDC Federation'],
    color: '#3b82f6',
    desc: 'Uses OIDC federation to query cloud resources keylessly, swapping short-lived Google identity tokens with AWS STS. Instantly verifies connectivity and populates regional telemetry metrics.'
  },
  {
    title: 'Autopilot Sync Worker',
    subtitle: 'Consolidated Serverless Execution',
    files: ['src/server/worker/worker.server.ts', 'src/routes/api/cron-sync.tsx'],
    tech: ['TypeScript', 'TanStack Start', 'Server Files'],
    color: '#10b981',
    desc: 'Our background worker executes inside standard Server Files triggered by secure crons. Processes multi-cloud telemetry, evaluates cost spikes, and triggers automated mobile app remediation.'
  },
  {
    title: 'Unified Storage & Rules',
    subtitle: 'Relational DB & Columnar Parquet Logs',
    files: ['src/server/worker/anomaly.server.ts', 'src/server/providers/gcs.server.ts'],
    tech: ['Supabase Postgres', 'GCP Storage', 'Apache Parquet'],
    color: '#8b5cf6',
    desc: 'Evaluates the 8 Golden Anomaly Rules. Stores primary user states and alerts in Supabase, while writing heavy, columnar telemetry logs directly to GCP Storage as binary Parquet files.'
  },
  {
    title: 'Agentic Delivery',
    subtitle: 'Context Stream for LLMs',
    files: ['src/routes/api/chat.tsx'],
    tech: ['OpenAI / Gemini API', 'Mobile App', 'JSON Audit Stream'],
    color: '#f59e0b',
    desc: 'Merges Postgres audit tables with raw Parquet files from GCS to build a rich historical timeline. Feeds local LLMs with context, allowing natural language queries on cost fluctuations.'
  }
];



/* ─── 3D Tilt on mouse ─── */
function useTilt(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const onMove = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      const rx = -((e.clientY - r.top - r.height / 2) / r.height) * 10;
      const ry = ((e.clientX - r.left - r.width / 2) / r.width) * 10;
      el.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) scale(1.02)`;
    };
    const onLeave = () => { el.style.transform = 'perspective(900px) rotateX(0) rotateY(0) scale(1)'; };
    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseleave', onLeave);
    return () => { el.removeEventListener('mousemove', onMove); el.removeEventListener('mouseleave', onLeave); };
  }, []);
}




interface Props { onOpenAuth: () => void; isLoggedIn?: boolean; userId?: string }

/* ════════════════════════════════════════════════════════════ */
const ArcOpsLanding: React.FC<Props> = ({ onOpenAuth, isLoggedIn, userId }) => {
  const cursorRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const featRef = useRef<HTMLDivElement>(null);
  const archRef = useRef<HTMLDivElement>(null);
  const waCardRef = useRef<HTMLDivElement>(null);
  const [activeMsg, setActiveMsg] = useState(0);
  const [activeStage, setActiveStage] = useState(0);
  const [tapState, setTapState] = useState<'idle' | 'tapped'>('idle');
  useTilt(waCardRef);

  const [currentTime, setCurrentTime] = useState('');
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      setCurrentTime(`${hours}:${minutes}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 60000);
    return () => clearInterval(interval);
  }, []);

  /* Lenis smooth scroll */
  useEffect(() => {
    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    return () => { lenis.destroy(); };
  }, []);

  /* Fluid cursor */
  useEffect(() => {
    let mx = window.innerWidth / 2, my = window.innerHeight / 2, cx = mx, cy = my;
    const el = cursorRef.current;
    const onMove = (e: MouseEvent) => { mx = e.clientX; my = e.clientY; };
    window.addEventListener('mousemove', onMove);
    const tick = () => { cx += (mx - cx) * 0.07; cy += (my - cy) * 0.07; if (el) { el.style.left = `${cx}px`; el.style.top = `${cy}px`; } requestAnimationFrame(tick); };
    tick();
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  /* WA message loop */
  useEffect(() => {
    let timer1: NodeJS.Timeout;
    let timer2: NodeJS.Timeout;
    let timer3: NodeJS.Timeout;
    let timer4: NodeJS.Timeout;

    const runCycle = () => {
      setActiveMsg(0);
      setTapState('idle');

      // 1. At 3.8s: simulate user tapping the button -> button scales down and highlights green
      timer1 = setTimeout(() => {
        setTapState('tapped');
      }, 3800);

      // 2. At 4.8s: render outgoing confirmation reply bubble
      timer2 = setTimeout(() => {
        setActiveMsg(1);
      }, 4800);

      // 3. At 6.2s: show confirmation message from autopilot
      timer3 = setTimeout(() => {
        setActiveMsg(2);
      }, 6200);

      // 4. At 11.2s: restart loop
      timer4 = setTimeout(() => {
        runCycle();
      }, 11200);
    };

    runCycle();

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(timer4);
    };
  }, []);

  /* GSAP scroll */
  useEffect(() => {
    const hero = heroRef.current, feat = featRef.current, arch = archRef.current;
    if (!hero || !feat || !arch) return;

    gsap.fromTo(Array.from(hero.children),
      { y: 80, opacity: 0 },
      { y: 0, opacity: 1, duration: 1.1, stagger: 0.14, ease: 'power3.out', delay: 0.15 }
    );
    gsap.fromTo(Array.from(feat.children),
      { y: 55, opacity: 0, scale: 0.93 },
      {
        y: 0, opacity: 1, scale: 1, duration: 0.8, stagger: 0.1, ease: 'power2.out',
        scrollTrigger: { trigger: feat, start: 'top 80%' }
      }
    );
    gsap.fromTo(arch, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 1, ease: 'power2.out', scrollTrigger: { trigger: arch, start: 'top 82%' } });
    return () => { ScrollTrigger.getAll().forEach(t => t.kill()); };
  }, []);


  return (
    <div className='bg-gray-700/10 backdrop-blur-lg min-h-screen overflow-x-hidden relative shadow-2xl'>
      <ParticleLayer />

      {/* Fluid glow */}
      <div ref={cursorRef} style={{ position: 'fixed', pointerEvents: 'none', zIndex: 2, width: 560, height: 560, borderRadius: '50%', transform: 'translate(-50%,-50%)', background: 'radial-gradient(circle, rgba(139,92,246,0.08) 0%, transparent 68%)', mixBlendMode: 'screen' }} />

      {/* Ambient blobs */}
      <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        <div className="animate-float-slow" style={{ position: 'absolute', top: '-8%', right: '-4%', width: 640, height: 640, borderRadius: '50%', background: 'radial-gradient(circle, rgba(139,92,246,0.06) 0%, transparent 65%)', filter: 'blur(50px)' }} />
        <div className="animate-float" style={{ position: 'absolute', bottom: '10%', left: '-8%', width: 720, height: 720, borderRadius: '50%', background: 'radial-gradient(circle, rgba(139,92,246,0.05) 0%, transparent 65%)', filter: 'blur(50px)' }} />
      </div>

      {/* ── HERO & TELEMETRY DEMO ROW ── */}
      <section style={{ position: 'relative', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '220px 24px 60px' }}>
        <style>{`
          @media (max-width: 968px) {
            .hero-grid-responsive {
              grid-template-columns: 1fr !important;
              text-align: center !important;
              gap: 48px !important;
            }
            .hero-align-responsive {
              align-items: center !important;
              text-align: center !important;
            }
            .hero-buttons-responsive {
              justify-content: center !important;
            }
            .hero-stats-responsive {
              justify-content: center !important;
              gap: 32px !important;
            }
          }
          @keyframes tap-ripple {
            0% {
              transform: translate(-50%, -50%) scale(0.2);
              opacity: 1;
            }
            100% {
              transform: translate(-50%, -50%) scale(2.2);
              opacity: 0;
            }
          }
        `}</style>

        <div
          ref={heroRef}
          style={{
            maxWidth: 1180,
            width: '100%',
            margin: '0 auto',
            display: 'grid',
            gridTemplateColumns: '1.2fr 0.8fr',
            alignItems: 'center',
            gap: 64,
          }}
          className="hero-grid-responsive"
        >
          {/* Left Column: Copy & Stats */}
          <div
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 22, textAlign: 'left' }}
            className="hero-align-responsive"
          >
            {/* Brand */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="animate-glow" style={{ width: 42, height: 42, borderRadius: 12, background: 'linear-gradient(135deg,#6d28d9,#3b0764)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 24px rgba(59,7,100,0.4)' }}>
                <img src="/logo.png" alt="ArcOps" style={{ width: 28, height: 28 }} />
              </div>
              <span style={{ fontWeight: 800, fontSize: 24, letterSpacing: '-0.03em', color: '#f4f4f5' }}>Finguard by ArcOps</span>
            </div>

            <div className="pill-badge">
              <span className="pill-dot" />
              Cloud Billing Anomaly Detector
            </div>

            <h1 style={{ fontSize: 'clamp(44px, 6.5vw, 84px)', fontWeight: 900, lineHeight: 1.05, letterSpacing: '-0.05em', color: '#fff', margin: 0 }}>
              One-Click<br />
              <span className="gradient-text">Cloud Reliability.</span>
            </h1>

            <p style={{ fontSize: 'clamp(17px, 1.8vw, 21px)', color: '#71717a', maxWidth: 600, lineHeight: 1.7, margin: 0 }}>
              ArcOps consolidates <strong style={{ color: '#a1a1aa', fontWeight: 600 }}>multiple fragmented cloud accounts</strong> into a single app.
            </p>

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }} className="hero-buttons-responsive">
              <button
                className="btn-hero-primary"
                onClick={() => {
                  if (isLoggedIn && userId) {
                    const appLink = import.meta.env.APP_LINK || "";
                    window.open(appLink, '_blank');
                  } else {
                    onOpenAuth();
                  }
                }}
              >
                Connect to App
              </button>
              <button
                className="btn-hero-secondary"
                onClick={() => {
                  if (isLoggedIn && userId) {
                    window.dispatchEvent(new CustomEvent('arcops:open-cloud'));
                  } else {
                    onOpenAuth();
                  }
                }}
              >
                Add Account
              </button>
            </div>
          </div>

          {/* Right Column: Normal Proportioned Smartphone Mockup */}
          <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
            <div
              ref={waCardRef}
              style={{
                width: '100%',
                maxWidth: 300,
                height: 625,
                position: 'relative',
                overflow: 'visible',
                transition: 'transform 0.15s ease',
              }}
            >
              {/* iPhone 17 Pro Deep Blue SVG Frame Overlay */}
              <img
                src="/iphone-mockup.svg"
                alt="iPhone 17 Pro"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  pointerEvents: 'none',
                  zIndex: 20,
                }}
              />

              {/* Screen Content Container (underneath SVG frame) */}
              <div
                style={{
                  position: 'absolute',
                  top: '2.2925%',
                  left: '4.318%',
                  width: '91.364%',
                  height: '95.415%',
                  overflow: 'hidden',
                  borderRadius: '36px',
                  background: 'rgba(9,9,11,0.96)',
                  display: 'flex',
                  flexDirection: 'column',
                  zIndex: 10,
                }}
              >
                {/* Top Notch & Time */}
                <div style={{ height: 48, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '16px 16px 0 20px', color: '#71717a', fontSize: 10, position: 'relative', background: 'transparent' }}>
                  <span style={{ fontWeight: 600 }}>{currentTime || '15:22'}</span>
                  {/* Battery / Wi-Fi indicators */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 8 }}>5G</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <div style={{ width: 1.5, height: 3, background: '#71717a' }} />
                      <div style={{ width: 1.5, height: 5, background: '#71717a' }} />
                      <div style={{ width: 1.5, height: 7, background: '#a1a1aa' }} />
                      <div style={{ width: 1.5, height: 8.5, background: '#a1a1aa' }} />
                    </div>
                    <div style={{ width: 13, height: 8, border: '1px solid #71717a', borderRadius: 2, padding: 0.5, display: 'flex', alignItems: 'center' }}>
                      <div style={{ width: '80%', height: '100%', background: '#a1a1aa', borderRadius: 0.5 }} />
                    </div>
                  </div>
                </div>

                {/* App Bar (WhatsApp style Header) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px 10px', background: 'rgba(20,20,23,0.92)', borderBottom: '1px solid rgba(63,63,70,0.45)', backdropFilter: 'blur(10px)' }}>
                  <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'linear-gradient(135deg,#6d28d9,#3b0764)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 10px rgba(109,40,217,0.25)' }}>
                    <img src="/logo.png" alt="ArcOps" style={{ width: 16, height: 16 }} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontWeight: 700, color: '#f4f4f5', fontSize: 12 }}>FinGuard Autopilot</span>
                      {/* Verified Badge */}
                      <svg viewBox="0 0 24 24" style={{ width: 11, height: 11, fill: '#a78bfa' }}>
                        <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                      </svg>
                    </div>
                    <div style={{ fontSize: 10, color: '#a78bfa', display: 'flex', alignItems: 'center', gap: 3, marginTop: 0.5 }}>
                      <span style={{ width: 4, height: 4, background: '#a78bfa', borderRadius: '50%', display: 'inline-block', boxShadow: '0 0 6px #a78bfa' }} />
                      online
                    </div>
                  </div>
                </div>

                {/* Chat Messages Body */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, flex: 1, overflowY: 'hidden', justifyContent: 'flex-start' }}>

                  {/* Bubble 1: Incoming Alert */}
                  <div style={{ opacity: activeMsg >= 0 ? 1 : 0, transform: activeMsg >= 0 ? 'translateY(0)' : 'translateY(8px)', transition: 'all 0.4s ease', display: 'flex', flexDirection: 'column', gap: 4, maxWidth: '95%', alignSelf: 'flex-start' }}>
                    <div style={{ background: 'rgba(24,24,27,0.96)', border: '1px solid rgba(63,63,70,0.6)', borderRadius: '14px 14px 14px 4px', padding: '10px 12px', boxShadow: '0 2px 8px rgba(0,0,0,0.3)' }}>
                      <div style={{ fontSize: 8.5, color: '#a1a1aa', marginBottom: 4, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>ArcOps Alert</div>

                      <div style={{ fontSize: 11.5, color: '#e4e4e7', lineHeight: 1.4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#f59e0b', marginBottom: 3 }}>
                          <AlertCircle size={12} strokeWidth={2.5} />
                          <strong style={{ color: '#f59e0b', fontSize: 11.5 }}>Billing Anomaly Detected</strong>
                        </div>
                        AWS us-east-1 spend spike: <strong style={{ color: '#f87171' }}>+240%</strong> in 12min<br />
                        <span style={{ color: '#71717a', fontSize: 10.5 }}>Root cause → runaway RDS read replicas</span>
                      </div>
                    </div>

                    {/* SIMULATED BUTTONS */}
                    <div style={{ display: 'flex', gap: 6, marginTop: 2, width: '100%' }}>
                      {/* Fix Now */}
                      <div
                        style={{
                          flex: 1,
                          textAlign: 'center',
                          background: tapState === 'tapped' ? 'rgba(139, 92, 246, 0.22)' : 'rgba(139, 92, 246, 0.08)',
                          border: tapState === 'tapped' ? '1px solid rgba(167, 139, 250, 0.7)' : '1px solid rgba(139, 92, 246, 0.35)',
                          borderRadius: 8,
                          padding: '6px 0',
                          fontSize: 10.5,
                          fontWeight: 600,
                          color: tapState === 'tapped' ? '#f3e8ff' : '#d8b4fe',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 3,
                          transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                          transform: tapState === 'tapped' ? 'scale(0.95)' : 'scale(1)',
                          boxShadow: tapState === 'tapped' ? '0 0 12px rgba(139, 92, 246, 0.35)' : 'none',
                          position: 'relative',
                          overflow: 'hidden'
                        }}
                      >
                        {tapState === 'tapped' && (
                          <div
                            style={{
                              position: 'absolute',
                              width: 36,
                              height: 36,
                              background: 'rgba(167, 139, 250, 0.5)',
                              borderRadius: '50%',
                              filter: 'blur(2px)',
                              left: '50%',
                              top: '50%',
                              animation: 'tap-ripple 0.5s ease-out forwards',
                              pointerEvents: 'none'
                            }}
                          />
                        )}
                        <Zap size={10} fill={tapState === 'tapped' ? '#d8b4fe' : 'none'} stroke={tapState === 'tapped' ? 'none' : 'currentColor'} />
                        Fix Now
                      </div>

                      {/* Dismiss */}
                      <div
                        style={{
                          flex: 1,
                          textAlign: 'center',
                          background: 'rgba(139, 92, 246, 0.08)',
                          border: '1px solid rgba(139, 92, 246, 0.35)',
                          borderRadius: 8,
                          padding: '6px 0',
                          fontSize: 10.5,
                          fontWeight: 600,
                          color: '#d8b4fe',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'all 0.3s ease',
                          opacity: tapState === 'tapped' ? 0.3 : 1
                        }}
                      >
                        Dismiss
                      </div>
                    </div>
                  </div>

                  {/* Bubble 2: Outgoing "FIX" Reply */}
                  {activeMsg >= 1 && (
                    <div
                      style={{
                        alignSelf: 'flex-end',
                        maxWidth: '75%',
                        background: 'rgba(109, 40, 217, 0.16)',
                        border: '1px solid rgba(139, 92, 246, 0.35)',
                        borderRadius: '14px 14px 4px 14px',
                        padding: '8px 12px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                        animation: 'otp-in 0.3s ease both',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        gap: 2
                      }}
                    >
                      <span style={{ fontSize: 11.5, color: '#d8b4fe', fontWeight: 600 }}>FIX</span>
                      <div style={{ fontSize: 8.5, color: '#a78bfa', display: 'flex', alignItems: 'center', gap: 2 }}>
                        <span>{currentTime || '15:22'}</span>
                        {/* Double checks */}
                        <svg viewBox="0 0 24 24" style={{ width: 10, height: 10, fill: '#a78bfa' }}>
                          <path d="M0.41 13.41L6 19l1.41-1.41L1.83 12m20.34-5.58L10.5 18.08l-4.88-4.88-1.42 1.42L10.5 20.92l13.08-13.08" />
                        </svg>
                      </div>
                    </div>
                  )}

                  {/* Bubble 3: Remediation Complete Response */}
                  {activeMsg >= 2 && (
                    <div
                      style={{
                        alignSelf: 'flex-start',
                        maxWidth: '95%',
                        background: 'rgba(24,24,27,0.96)',
                        border: '1px solid rgba(63,63,70,0.6)',
                        borderRadius: '14px 14px 14px 4px',
                        padding: '10px 12px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                        animation: 'otp-in 0.3s ease both'
                      }}
                    >
                      <div style={{ fontSize: 11.5, color: '#e4e4e7', lineHeight: 1.4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#10b981', marginBottom: 3 }}>
                          <Zap size={12} fill="#10b981" stroke="none" />
                          <strong style={{ color: '#10b981', fontSize: 11.5 }}>Autopilot Downgrade Complete</strong>
                        </div>
                        Runaway RDS replicas terminated successfully<br />
                        <strong style={{ color: '#10b981', fontSize: 13 }}>$1,820 saved</strong> <span style={{ color: '#71717a', fontSize: 9.5 }}>· System nominal</span>
                      </div>
                    </div>
                  )}

                </div>

                {/* Bottom Status bar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px 12px', background: 'rgba(12,12,14,0.98)', borderTop: '1px solid rgba(63,63,70,0.3)' }}>
                  <div style={{ display: 'flex', gap: 3, alignItems: 'center', background: 'rgba(24,24,27,0.9)', padding: '5px 8px', borderRadius: 10 }}>
                    {[0, 0.22, 0.44].map((d, i) => <div key={i} style={{ width: 4, height: 4, background: '#a78bfa', borderRadius: '50%', animation: `blink-cur 1.2s ${d}s ease-in-out infinite` }} />)}
                  </div>
                  <span style={{ color: '#71717a', fontSize: 10, fontWeight: 500 }}>ArcOps analyzing telemetry…</span>
                </div>

                {/* Home Indicator Bar */}
                <div style={{ height: 16, background: '#09090b', position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                  <div style={{ width: 80, height: 3.5, background: 'rgba(255,255,255,0.15)', borderRadius: 1.5 }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <div className="section-divider hidden md:block" style={{ margin: '24px 0' }} />

      {/* ── UNIFIED ARCHITECTURE & FEATURES ── */}

      <section className="hidden md:block" style={{ position: 'relative', zIndex: 10, padding: '48px 24px 96px' }}>
        <div style={{ maxWidth: 1160, margin: '0 auto' }}>
          {/* Header */}
          <div style={{ textAlign: 'center', marginBottom: 60 }}>
            <div className="pill-badge" style={{ marginBottom: 22 }}>Continuous Cost Governance</div>
            <h2 style={{ fontSize: 'clamp(40px,5.5vw,60px)', fontWeight: 800, letterSpacing: '-0.04em', color: '#fff', lineHeight: 1.1 }}>
              Real-time detection,<br /><span className="gradient-text">automated remediation.</span>
            </h2>
            <p style={{ fontSize: 18, color: '#a1a1aa', marginTop: 20, maxWidth: 760, marginLeft: 'auto', marginRight: 'auto', lineHeight: 1.7 }}>
              Ingests cloud telemetry logs securely using keyless federation, evaluates cost anomalies in real-time, and triggers mitigation workflows instantly.
            </p>
          </div>

          {/* Interactive Console */}
          <div ref={archRef} className="glass-card animate-scanline" style={{ background: 'rgba(9,9,11,0.98)', border: '1px solid rgba(39,39,42,0.7)', borderRadius: 24, padding: '40px', boxShadow: '0 32px 64px rgba(0,0,0,0.5)', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(255,255,255,0.005) 2px,rgba(255,255,255,0.005) 4px)', pointerEvents: 'none', borderRadius: 24 }} />

            {/* Console Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 36, borderBottom: '1px solid rgba(39,39,42,0.6)', paddingBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontFamily: "'JetBrains Mono',monospace", fontSize: 15, color: '#52525b' }}>
                <div style={{ display: 'flex', gap: 7 }}>{['#ef4444', '#f59e0b', '#10b981'].map(c => <div key={c} style={{ width: 12, height: 12, borderRadius: '50%', background: c }} />)}</div>
                <span style={{ marginLeft: 8, color: '#a1a1aa' }}>(finguard</span><span>@</span><span style={{ color: '#c084fc' }}>architechure</span><span>)-[~/server-pipeline]</span>
              </div>
              <div style={{ fontSize: 12, fontFamily: "'JetBrains Mono',monospace", color: '#71717a', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Stage {activeStage + 1} of {stages.length}
              </div>
            </div>

            {/* Console Workspace */}
            <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 40 }}>

              {/* Left Column: Interactive Stages */}
              <div ref={featRef} style={{ display: 'flex', flexDirection: 'column', gap: 14, borderRight: '1px solid rgba(39,39,42,0.6)', paddingRight: 32 }}>
                {stages.map((stage, index) => {
                  const isActive = index === activeStage;
                  return (
                    <button
                      key={stage.title}
                      onClick={() => setActiveStage(index)}
                      style={{
                        textAlign: 'left',
                        padding: '18px 20px',
                        borderRadius: 16,
                        background: isActive ? `${stage.color}0d` : 'rgba(24,24,27,0.4)',
                        border: isActive ? `1.5px solid ${stage.color}88` : '1.5px solid rgba(39,39,42,0.4)',
                        cursor: 'pointer',
                        transition: 'all 0.25s ease',
                        outline: 'none',
                        boxShadow: isActive ? `0 0 20px ${stage.color}15` : 'none',
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6
                      }}
                    >
                      {/* Active Indicator Glow Dot */}
                      {isActive && (
                        <div style={{ position: 'absolute', left: -2, top: '50%', transform: 'translateY(-50%)', width: 4, height: 28, background: stage.color, borderRadius: '0 4px 4px 0' }} />
                      )}
                      <div style={{ fontSize: 16, fontWeight: 700, color: isActive ? '#fff' : '#d4d4d8', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono',monospace", color: stage.color }}>0{index + 1}.</span>
                        {stage.title}
                      </div>
                      <div style={{ fontSize: 13, color: isActive ? '#a1a1aa' : '#71717a', fontWeight: 500 }}>{stage.subtitle}</div>
                    </button>
                  );
                })}
              </div>

              {/* Right Column: Stage Inspection Details */}
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 320 }}>
                {/* Upper block */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: stages[activeStage].color, background: `${stages[activeStage].color}12`, border: `1px solid ${stages[activeStage].color}33`, padding: '4px 10px', borderRadius: 6 }}>
                      Active Module
                    </div>
                    <span style={{ color: '#52525b', fontSize: 14, fontFamily: "'JetBrains Mono',monospace" }}>{stages[activeStage].subtitle}</span>
                  </div>

                  <h3 style={{ fontSize: 26, fontWeight: 800, color: '#fff', marginBottom: 16 }}>
                    {stages[activeStage].title}
                  </h3>

                  <p style={{ fontSize: 16, color: '#a1a1aa', lineHeight: 1.8, marginBottom: 28 }}>
                    {stages[activeStage].desc}
                  </p>
                </div>

                {/* Lower block (Files & Tech stack) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {/* File paths list */}
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#52525b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8, fontFamily: "'JetBrains Mono',monospace" }}>
                      Source Files
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      {stages[activeStage].files.map(f => (
                        <div key={f} style={{ background: 'rgba(24,24,27,0.9)', border: '1px solid rgba(63,63,70,0.5)', padding: '6px 12px', borderRadius: 8, fontSize: 13, fontFamily: "'JetBrains Mono',monospace", color: '#d4d4d8' }}>
                          <span style={{ color: '#52525b', marginRight: 4 }}>└─</span> {f}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tech stack badges */}
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#52525b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8, fontFamily: "'JetBrains Mono',monospace" }}>
                      Core Stack
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      {stages[activeStage].tech.map(t => (
                        <div key={t} style={{ background: `${stages[activeStage].color}08`, border: `1.5px solid ${stages[activeStage].color}22`, padding: '6px 14px', borderRadius: 10, fontSize: 13, fontWeight: 600, color: '#f4f4f5' }}>
                          {t}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

              </div>

            </div>

          </div>

        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer style={{ position: 'relative', zIndex: 10, borderTop: '1px solid rgba(39,39,42,0.5)', padding: '36px 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 30, height: 30, borderRadius: 8, background: 'linear-gradient(135deg,#6d28d9,#3b0764)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img src="/logo.png" alt="ArcOps" style={{ width: 20, height: 20 }} />
          </div>
          <span style={{ fontWeight: 700, color: '#52525b', fontSize: 18 }}>Finguard by ArcOps</span>
        </div>
        <p style={{ fontSize: 15, color: '#3f3f46' }}>© 2026 ArcOps — Agentic Multi-Cloud Intelligence</p>
        <div style={{ display: 'flex', gap: 22 }}>
          {[{ icon: 'fab fa-github' }, { icon: 'fab fa-twitter' }, { icon: 'fab fa-linkedin' }].map(s => (
            <a key={s.icon} href="#" style={{ color: '#3f3f46', fontSize: 22, textDecoration: 'none', transition: 'color 0.2s' }}
              onMouseOver={e => (e.currentTarget.style.color = '#c084fc')}
              onMouseOut={e => (e.currentTarget.style.color = '#3f3f46')}>
              <i className={s.icon} />
            </a>
          ))}
        </div>
      </footer>
    </div>
  );
};

export default ArcOpsLanding;
