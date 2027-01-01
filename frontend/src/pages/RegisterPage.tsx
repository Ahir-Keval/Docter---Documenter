import React, { useState } from 'react';
import { Navigate, Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Lock, UserPlus, AlertCircle, CheckCircle2 } from 'lucide-react';
import { GoogleLogin } from '@react-oauth/google';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/session';

const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, setCurrentUser } = useAppStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  if (currentUser) return <Navigate to="/" replace />;

  const getPasswordStrength = () => {
    if (password.length === 0) return null;
    if (password.length < 8) return { label: 'Too short', color: 'var(--error)', pct: 25 };
    if (password.length < 12) return { label: 'Fair', color: '#F59E0B', pct: 60 };
    return { label: 'Strong', color: '#059669', pct: 100 };
  };

  const strength = getPasswordStrength();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      if (!otpSent) {
        const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/auth/send-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, purpose: 'register' }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Failed to send verification code');
        setOtpSent(true);
        return;
      }
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, otp }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Registration failed');
      // Auto-login after registration
      const user = await apiClient.login(email, password);
      setCurrentUser({ id: user.id, email: user.email });
      navigate('/');
    } catch (err: any) {
      // If email is already registered, try logging in with the provided password
      if (err.message && err.message.toLowerCase().includes('already registered')) {
        try {
          const user = await apiClient.login(email, password);
          setCurrentUser({ id: user.id, email: user.email });
          navigate('/');
          return;
        } catch {
          setError(`This email is already registered. Please sign in with your password.`);
          return;
        }
      }
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%', boxSizing: 'border-box' as const,
    padding: '0.65rem 0.875rem 0.65rem 2.5rem',
    borderRadius: 'var(--radius-md)',
    border: '1.5px solid var(--border)',
    backgroundColor: 'var(--bg-main)',
    color: 'var(--text-main)',
    fontSize: '0.95rem',
    outline: 'none',
    transition: 'border-color 0.15s',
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
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 56, height: 56, borderRadius: '14px',
            backgroundColor: 'var(--primary)',
            marginBottom: '1rem', boxShadow: 'var(--shadow-md)',
          }}>
            <UserPlus size={28} color="var(--bg-card)" />
          </div>
          <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
            Create an account
          </h1>
          <p className="text-muted" style={{ marginTop: '0.4rem', fontSize: '0.95rem' }}>
            Start formatting documents with AI — free
          </p>
        </div>

        <div className="card card-static" style={{ padding: '2rem' }}>
          <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'center' }}>
            <GoogleLogin
              onSuccess={async (credentialResponse) => {
                if (credentialResponse.credential) {
                  setLoading(true);
                  setError(null);
                  try {
                    const user = await apiClient.loginWithGoogle(credentialResponse.credential);
                    setCurrentUser({ id: user.id, email: user.email });
                    navigate('/');
                  } catch (err: any) {
                    setError(err.message || 'Google registration failed');
                  } finally {
                    setLoading(false);
                  }
                }
              }}
              onError={() => setError('Google registration failed.')}
              useOneTap
              theme="outline"
              size="large"
              shape="rectangular"
              text="signup_with"
              width="356px"
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', margin: '1rem 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--border)' }} />
            <span style={{ padding: '0 1rem' }}>OR SIGN UP WITH EMAIL</span>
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
                <input id="reg-email" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"
                  style={inputStyle}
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
                <input id="reg-password" type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Min 8 characters"
                  style={inputStyle}
                  onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
                  onBlur={e => (e.target.style.borderColor = 'var(--border)')}
                />
              </div>
              {strength && (
                <div style={{ marginTop: '0.5rem' }}>
                  <div style={{ height: 4, borderRadius: 2, backgroundColor: 'var(--bg-panel)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${strength.pct}%`, backgroundColor: strength.color, transition: 'width 0.3s ease' }} />
                  </div>
                  <span style={{ fontSize: '0.75rem', color: strength.color, fontWeight: 600, marginTop: '0.25rem', display: 'block' }}>
                    {strength.label}
                  </span>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--text-main)' }}>
                Confirm password
              </label>
              <div style={{ position: 'relative' }}>
                {confirm && confirm === password
                  ? <CheckCircle2 size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--success)' }} />
                  : <Lock size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                }
                <input id="reg-confirm" type="password" required value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Repeat password"
                  style={inputStyle}
                  onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
                  onBlur={e => (e.target.style.borderColor = 'var(--border)')}
                />
              </div>
            </div>

            {otpSent && (
              <div>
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

            <button
              id="reg-submit"
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '0.75rem', fontSize: '1rem', fontWeight: 700, marginTop: '0.25rem' }}
            >
              {loading ? (otpSent ? 'Creating account...' : 'Sending code...') : (otpSent ? 'Verify & Create account' : 'Send Verification Code')}
            </button>
          </form>
        </div>

        <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
            Sign in
          </Link>
        </p>
      </div>
    </motion.div>
  );
};

export default RegisterPage;
