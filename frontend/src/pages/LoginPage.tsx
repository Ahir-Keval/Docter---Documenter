import React, { useState } from 'react';
import { Navigate, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Lock, LogIn, AlertCircle } from 'lucide-react';
import { GoogleLogin } from '@react-oauth/google';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/session';

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, setCurrentUser } = useAppStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect') || (sessionStorage.getItem('docter_pending_download') ? '/preview' : '/');
  if (currentUser) return <Navigate to={redirectTo} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetMsg(null);
    setLoading(true);
    try {
      if (resetMode) {
        if (!otpSent) {
          const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/auth/send-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, purpose: 'reset' }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.detail || 'Failed to send code');
          setOtpSent(true);
          setResetMsg('6-digit verification code sent to your email.');
          return;
        }
        const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, otp }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Password reset failed');
        setResetMsg(data.message || 'Password updated. You can now sign in.');
        setResetMode(false);
        setOtpSent(false);
        setOtp('');
        return;
      }
      const user = await apiClient.login(email, password);
      setCurrentUser({ id: user.id, email: user.email });
      navigate(redirectTo);
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        minHeight: '80vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem',
      }}
    >
      <div style={{ width: '100%', maxWidth: '420px' }}>
        {/* Logo / Brand */}
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 56, height: 56, borderRadius: '14px',
            background: 'var(--primary)',
            marginBottom: '1rem', boxShadow: 'var(--shadow-md)',
          }}>
            <LogIn size={28} color="white" />
          </div>
          <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
            Welcome back
          </h1>
          <p className="text-muted" style={{ marginTop: '0.4rem', fontSize: '0.95rem' }}>
            Sign in to your Docter AI Studio account
          </p>
        </div>

        <div className="card card-static" style={{ padding: '1.5rem 1.25rem', position: 'relative' }}>
          {loading && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: 'rgba(255, 255, 255, 0.88)',
                backdropFilter: 'blur(3px)',
                borderRadius: 'inherit',
                zIndex: 10,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.75rem',
                padding: '1.5rem',
                textAlign: 'center',
              }}
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                style={{
                  width: '32px',
                  height: '32px',
                  border: '3px solid var(--border)',
                  borderTopColor: 'var(--accent)',
                  borderRadius: '50%',
                }}
              />
              <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.95rem' }}>
                Signing you in...
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Verifying your account & waking up server if idle
              </div>
            </div>
          )}
          <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'center', width: '100%', overflow: 'hidden' }}>
            <GoogleLogin
              onSuccess={async (credentialResponse) => {
                if (credentialResponse.credential) {
                  setLoading(true);
                  setError(null);
                  try {
                    const user = await apiClient.loginWithGoogle(credentialResponse.credential);
                    setCurrentUser({ id: user.id, email: user.email });
                    navigate(redirectTo);
                  } catch (err: any) {
                    setError(err.message || 'Google login failed');
                  } finally {
                    setLoading(false);
                  }
                }
              }}
              onError={() => setError('Google login failed.')}
              useOneTap
              theme="outline"
              size="large"
              shape="rectangular"
              width={window.innerWidth <= 480 ? "270px" : "330px"}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', margin: '1rem 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--border)' }} />
            <span style={{ padding: '0 1rem' }}>OR CONTINUE WITH EMAIL</span>
            <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--border)' }} />
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

            {error && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)',
                backgroundColor: 'rgba(239,68,68,0.1)', color: 'var(--error)',
                fontSize: '0.875rem', fontWeight: 500,
              }}>
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--text-main)' }}>
                Email address
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '0.65rem 0.875rem 0.65rem 2.5rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1.5px solid var(--border)',
                    backgroundColor: 'var(--bg-main)',
                    color: 'var(--text-main)',
                    fontSize: '0.95rem',
                    outline: 'none',
                    transition: 'border-color 0.15s',
                  }}
                  onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
                  onBlur={e => (e.target.style.borderColor = 'var(--border)')}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--text-main)' }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '0.65rem 0.875rem 0.65rem 2.5rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1.5px solid var(--border)',
                    backgroundColor: 'var(--bg-main)',
                    color: 'var(--text-main)',
                    fontSize: '0.95rem',
                    outline: 'none',
                    transition: 'border-color 0.15s',
                  }}
                  onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
                  onBlur={e => (e.target.style.borderColor = 'var(--border)')}
                />
              </div>
            </div>

            {resetMode && otpSent && (
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--text-main)' }}>
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  required
                  value={otp}
                  onChange={e => setOtp(e.target.value)}
                  placeholder="123456"
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '0.65rem 0.875rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1.5px solid var(--border)',
                    backgroundColor: 'var(--bg-main)',
                    color: 'var(--text-main)',
                    fontSize: '0.95rem',
                  }}
                />
              </div>
            )}

            {resetMsg && (
              <div style={{ padding: '0.75rem', marginBottom: '1rem', borderRadius: 'var(--radius-md)', backgroundColor: '#DCFCE7', color: '#166534', fontSize: '0.85rem' }}>
                {resetMsg}
              </div>
            )}

            <button
              id="login-submit"
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '0.75rem', fontSize: '1rem', fontWeight: 700, marginTop: '0.25rem' }}
            >
              {loading ? (resetMode ? (otpSent ? 'Updating...' : 'Sending code...') : 'Signing in...') : (resetMode ? (otpSent ? 'Update Password' : 'Send Verification Code') : 'Sign in')}
            </button>

            <div style={{ textAlign: 'right', marginTop: '0.6rem' }}>
              <button
                type="button"
                onClick={() => { setResetMode(!resetMode); setError(null); setResetMsg(null); }}
                style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: '0.82rem', cursor: 'pointer', padding: 0 }}
              >
                {resetMode ? 'Back to Sign in' : 'Forgot password?'}
              </button>
            </div>
          </form>
        </div>

        <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          Don't have an account?{' '}
          <Link to="/register" style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
            Create one
          </Link>
        </p>
      </div>
    </motion.div>
  );
};

export default LoginPage;
