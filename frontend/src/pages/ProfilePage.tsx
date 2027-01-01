import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  User,
  Mail,
  Camera,
  Upload,
  Save,
  CheckCircle2,
  AlertCircle,
  Shield,
  Link as LinkIcon,
} from 'lucide-react';
import { useAppStore } from '../store/session';
import { apiClient, API_BASE } from '../api/client';

export const ProfilePage: React.FC = () => {
  const { currentUser, setCurrentUser } = useAppStore();
  const [fullName, setFullName] = useState(currentUser?.full_name || '');
  const [avatarUrl, setAvatarUrl] = useState(currentUser?.avatar_url || '');
  const [loading, setLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetch(`${API_BASE}/auth/account`, {
        method: 'DELETE',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || 'Failed to delete account');
      }
      localStorage.removeItem('auth_token');
      localStorage.removeItem('docter-storage');
      window.location.href = '/login';
    } catch (err: any) {
      alert(err?.message || 'Failed to delete account');
      setIsDeleting(false);
      setConfirmDeleteAccount(false);
    }
  };
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const updated = await apiClient.updateProfile(fullName, avatarUrl);
      setCurrentUser(updated);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }

    setUploadingAvatar(true);
    setError(null);

    try {
      const updated = await apiClient.uploadAvatar(file);
      setCurrentUser(updated);
      setAvatarUrl(updated.avatar_url || '');
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to upload profile image');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const displayName = currentUser?.full_name || currentUser?.email.split('@')[0] || 'User';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      style={{ maxWidth: '760px', margin: '2rem auto 4rem', padding: '0 1.5rem' }}
    >
      {/* Hidden File Input for Avatar Upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/png, image/jpeg, image/webp"
        style={{ display: 'none' }}
      />

      {/* Clean Page Title Header */}
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.025em', margin: 0 }}>
          Account Profile
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginTop: '0.35rem' }}>
          Manage your personal details, profile picture, and display preferences
        </p>
      </div>

      {/* Main Profile Card */}
      <div
        className="card"
        style={{
          borderRadius: '16px',
          padding: '2.25rem',
          backgroundColor: 'white',
          border: '1px solid var(--border)',
          boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
        }}
      >
        {/* Avatar Upload Header Section */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.75rem',
            paddingBottom: '2rem',
            marginBottom: '2rem',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div
            style={{ position: 'relative', cursor: 'pointer' }}
            onClick={() => fileInputRef.current?.click()}
            title="Click to change profile picture"
          >
            {currentUser?.avatar_url ? (
              <img
                src={currentUser.avatar_url}
                alt={displayName}
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '2px solid var(--border)',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                }}
              />
            ) : (
              <div
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: '50%',
                  backgroundColor: '#1E293B',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '2.25rem',
                  fontWeight: 700,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                }}
              >
                {initial}
              </div>
            )}

            {/* Subtle Camera Icon Badge */}
            <div
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: 30,
                height: 30,
                borderRadius: '50%',
                backgroundColor: 'var(--primary)',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid white',
                boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
              }}
            >
              {uploadingAvatar ? (
                <div className="spinner-sm" style={{ borderColor: 'white white transparent transparent', width: 12, height: 12 }} />
              ) : (
                <Camera size={14} />
              )}
            </div>
          </div>

          <div style={{ flex: 1 }}>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>
              {displayName}
            </h3>
            <p style={{ margin: '0.2rem 0 0.85rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              Upload a JPG, PNG, or WEBP image file to use as your avatar.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              style={{
                padding: '0.45rem 0.9rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                borderRadius: '8px',
              }}
            >
              <Upload size={14} /> {uploadingAvatar ? 'Uploading...' : 'Upload New Avatar'}
            </button>
          </div>
        </div>

        {/* Notifications / Alerts */}
        {error && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              backgroundColor: '#FEF2F2',
              border: '1px solid #FCA5A5',
              color: '#991B1B',
              fontSize: '0.875rem',
              fontWeight: 500,
              marginBottom: '1.5rem',
            }}
          >
            <AlertCircle size={16} /> {error}
          </div>
        )}

        {success && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              backgroundColor: '#ECFDF5',
              border: '1px solid #6EE7B7',
              color: '#065F46',
              fontSize: '0.875rem',
              fontWeight: 600,
              marginBottom: '1.5rem',
            }}
          >
            <CheckCircle2 size={16} /> Profile changes saved successfully!
          </div>
        )}

        {/* Profile Information Form */}
        <form onSubmit={handleProfileSave} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--text-main)' }}>
              Display Username / Full Name
            </label>
            <div style={{ position: 'relative' }}>
              <User
                size={16}
                style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your name or username"
                style={{
                  width: '100%',
                  padding: '0.65rem 0.9rem 0.65rem 2.5rem',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                  backgroundColor: 'white',
                  fontSize: '0.92rem',
                  color: 'var(--text-main)',
                }}
              />
            </div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem', display: 'block' }}>
              This will be displayed in the header navigation menu instead of your raw email.
            </span>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--text-main)' }}>
              Email Address
            </label>
            <div style={{ position: 'relative' }}>
              <Mail
                size={16}
                style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              />
              <input
                type="email"
                value={currentUser?.email || ''}
                disabled
                style={{
                  width: '100%',
                  padding: '0.65rem 0.9rem 0.65rem 2.5rem',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                  backgroundColor: 'rgba(0,0,0,0.03)',
                  color: 'var(--text-muted)',
                  fontSize: '0.92rem',
                  cursor: 'not-allowed',
                }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--text-main)' }}>
              Profile Avatar URL (Optional External Link)
            </label>
            <div style={{ position: 'relative' }}>
              <LinkIcon
                size={16}
                style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              />
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.jpg"
                style={{
                  width: '100%',
                  padding: '0.65rem 0.9rem 0.65rem 2.5rem',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                  backgroundColor: 'white',
                  fontSize: '0.92rem',
                  color: 'var(--text-main)',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.75rem' }}>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{
                padding: '0.65rem 1.4rem',
                fontSize: '0.9rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                borderRadius: '10px',
              }}
            >
              <Save size={16} /> {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

        {/* Security & Authentication Info */}
        <div style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border)' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              color: 'var(--text-muted)',
              fontSize: '0.85rem',
            }}
          >
            <Shield size={16} color="var(--primary)" />
            <span>Account secured with Supabase Cloud DB & HttpOnly JWT cookies</span>
          </div>
          <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn"
              onClick={() => setConfirmDeleteAccount(true)}
              style={{ backgroundColor: 'rgba(220, 38, 38, 0.1)', color: '#DC2626', border: '1px solid rgba(220, 38, 38, 0.25)', fontSize: '0.85rem' }}
            >
              Delete Account
            </button>
          </div>
        </div>
      </div>

      {confirmDeleteAccount && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => !isDeleting && setConfirmDeleteAccount(false)}
        >
          <div className="card card-static" style={{ maxWidth: '400px', width: '100%', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 className="h3" style={{ margin: '0 0 0.5rem' }}>Delete Account</h3>
            <p className="text-muted" style={{ margin: '0 0 1.25rem', fontSize: '0.9rem' }}>
              Are you sure you want to permanently delete your account? This cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button className="btn btn-secondary" disabled={isDeleting} onClick={() => setConfirmDeleteAccount(false)}>Cancel</button>
              <button
                className="btn"
                disabled={isDeleting}
                style={{ backgroundColor: '#DC2626', color: '#FFFFFF', border: 'none' }}
                onClick={handleDeleteAccount}
              >
                {isDeleting ? 'Deleting...' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
