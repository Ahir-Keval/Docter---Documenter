import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import UploadPage from './pages/UploadPage';
import BatchUploadPage from './pages/BatchUploadPage';
import TemplatePage from './pages/TemplatePage';
import PlanPage from './pages/PlanPage';
import ProcessingPage from './pages/ProcessingPage';
import PreviewPage from './pages/PreviewPage';
import ReportPage from './pages/ReportPage';
import SettingsPage from './pages/SettingsPage';
import HistoryPage from './pages/HistoryPage';
import AboutPage from './pages/AboutPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import { ProfilePage } from './pages/ProfilePage';
import ProtectedRoute from './components/ProtectedRoute';
import { DocTerLogo } from './components/DocTerLogo';
import { DraftTossModal } from './components/DraftTossModal';
import { Footer } from './components/Footer';
import NotFoundPage from './pages/NotFoundPage';
import PrivacyPage from './pages/PrivacyPage';
import TermsPage from './pages/TermsPage';
import { ToastContainer } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Settings as SettingsIcon, History, Info, Files, LogOut, User, Menu, X, Sun, Moon } from 'lucide-react';
import { useAppStore } from './store/session';
import { apiClient } from './api/client';

function Header() {
  const { currentUser, logoutUser, darkMode, toggleDarkMode } = useAppStore();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDraftTossOpen, setIsDraftTossOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await apiClient.logout();
    } catch (e) {
      // ignore
    } finally {
      logoutUser();
      navigate('/login');
    }
  };

  return (
    <header style={{ 
      background: 'rgba(248,247,245,0.92)', 
      backdropFilter: 'blur(10px)',
      borderBottom: '1px solid var(--border)',
      padding: '0.85rem 1.5rem',
      position: 'sticky',
      top: 0,
      zIndex: 100
    }}>
      <div className="container flex-between">
        {/* Logo + Clean Header Navigation Items */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '2.5rem' }}>
          <Link 
            to="/" 
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} 
            style={{ textDecoration: 'none', color: 'inherit' }}
          >
            <DocTerLogo size="md" onEasterEggTrigger={() => setIsDraftTossOpen(true)} />
          </Link>

          {currentUser && (
            <nav className="header-nav-list" style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
              <Link 
                to="/batch" 
                className="nav-item-link"
                style={{
                  fontSize: '0.92rem', fontWeight: 600, color: 'var(--primary)',
                  textDecoration: 'none',
                  display: 'flex', alignItems: 'center', gap: '0.4rem'
                }}
              >
                <Files size={16} /> Batch Mode
              </Link>

              <Link 
                to="/history" 
                className="nav-item-link"
                style={{
                  fontSize: '0.92rem', fontWeight: 600, color: 'var(--primary)',
                  textDecoration: 'none',
                  display: 'flex', alignItems: 'center', gap: '0.4rem'
                }}
              >
                <History size={16} /> My Library
              </Link>

              <Link 
                to="/about" 
                className="nav-item-link"
                style={{
                  fontSize: '0.92rem', fontWeight: 600, color: 'var(--primary)',
                  textDecoration: 'none',
                  display: 'flex', alignItems: 'center', gap: '0.4rem'
                }}
              >
                <Info size={16} /> About Us
              </Link>

              <Link 
                to="/profile" 
                className="nav-item-link"
                style={{
                  fontSize: '0.92rem', fontWeight: 600, color: 'var(--primary)',
                  textDecoration: 'none',
                  display: 'flex', alignItems: 'center', gap: '0.4rem'
                }}
              >
                <User size={16} /> Profile
              </Link>
            </nav>
          )}
        </div>

          {/* Right Side Action Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {/* Dark Mode Toggle */}
            <button
              onClick={toggleDarkMode}
              className="btn btn-secondary"
              style={{ padding: '0.55rem', borderRadius: '50%', cursor: 'pointer' }}
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle dark mode"
            >
              {darkMode ? <Sun size={18} color="#F59E0B" /> : <Moon size={18} color="var(--primary)" />}
            </button>

            <div className="desktop-user-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {currentUser ? (
                <>
                  <Link 
                    to="/profile" 
                    className="user-avatar-link"
                    style={{ 
                      display: 'flex', alignItems: 'center', gap: '0.5rem',
                      textDecoration: 'none', color: 'var(--text-main)',
                      fontSize: '0.92rem', fontWeight: 600,
                      marginRight: '0.25rem'
                    }}
                    title="My Profile"
                  >
                    {currentUser.avatar_url ? (
                      <img 
                        src={currentUser.avatar_url} 
                        alt="Avatar" 
                        style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} 
                      />
                    ) : (
                      <div style={{
                        width: 32, height: 32, borderRadius: '50%',
                        background: 'var(--primary)',
                        color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.85rem', fontWeight: 700
                      }}>
                        {(currentUser.full_name || currentUser.email).charAt(0).toUpperCase()}
                      </div>
                    )}
                    <span className="header-user-name">{currentUser.full_name || currentUser.email.split('@')[0]}</span>
                  </Link>
                  <Link to="/settings" className="btn btn-secondary desktop-only-btn" style={{ padding: '0.55rem', borderRadius: '50%' }} title="Settings">
                    <SettingsIcon size={18} />
                  </Link>
                  <button onClick={handleLogout} className="btn btn-secondary desktop-only-btn" style={{ padding: '0.55rem', borderRadius: '50%', color: 'var(--error)' }} title="Logout">
                    <LogOut size={18} />
                  </button>
                </>
              ) : (
                <div className="desktop-only-auth" style={{ display: 'flex', gap: '0.5rem' }}>
                  <Link to="/login" className="btn btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}>Log in</Link>
                  <Link to="/register" className="btn btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}>Sign up</Link>
                </div>
              )}
            </div>

          {/* Hamburger Menu Toggle for Mobile */}
          <button 
            className="mobile-hamburger-btn" 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label="Toggle navigation menu"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.4rem', color: 'var(--primary)' }}
          >
            {isMobileMenuOpen ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
      </div>

      {/* Slide-out Mobile Navigation Drawer Sidebar */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', justifyContent: 'flex-end' }}>
            {/* Dark Backdrop Overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
            />

            {/* Slide-out Drawer */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              style={{
                position: 'relative', width: '295px', height: '100%', backgroundColor: 'white',
                boxShadow: '-6px 0 28px rgba(0,0,0,0.18)', padding: '1.5rem', display: 'flex',
                flexDirection: 'column', justifyContent: 'space-between', zIndex: 10000
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.75rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--border)' }}>
                  <DocTerLogo size="sm" />
                  <button onClick={() => setIsMobileMenuOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem' }}>
                    <X size={22} color="var(--primary)" />
                  </button>
                </div>

                {currentUser && (
                  <div style={{ padding: '0.9rem', borderRadius: '12px', backgroundColor: 'var(--bg-panel)', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem', border: '1px solid var(--border)' }}>
                    {currentUser.avatar_url ? (
                      <img src={currentUser.avatar_url} alt="Avatar" style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--primary)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.95rem' }}>
                        {(currentUser.full_name || currentUser.email).charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div style={{ overflow: 'hidden' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{currentUser.full_name || 'User'}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{currentUser.email}</div>
                    </div>
                  </div>
                )}

                <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <Link to="/batch" onClick={() => setIsMobileMenuOpen(false)} className="mobile-drawer-item">
                    <Files size={18} /> Batch Mode
                  </Link>
                  <Link to="/history" onClick={() => setIsMobileMenuOpen(false)} className="mobile-drawer-item">
                    <History size={18} /> My Library
                  </Link>
                  <Link to="/about" onClick={() => setIsMobileMenuOpen(false)} className="mobile-drawer-item">
                    <Info size={18} /> About Us
                  </Link>
                  {currentUser && (
                    <>
                      <Link to="/profile" onClick={() => setIsMobileMenuOpen(false)} className="mobile-drawer-item">
                        <User size={18} /> Profile Settings
                      </Link>
                      <Link to="/settings" onClick={() => setIsMobileMenuOpen(false)} className="mobile-drawer-item">
                        <SettingsIcon size={18} color="var(--primary)" /> App Settings
                      </Link>
                    </>
                  )}
                  <button
                    onClick={() => { toggleDarkMode(); }}
                    className="mobile-drawer-item"
                    style={{ background: 'none', border: 'none', width: '100%', cursor: 'pointer', textAlign: 'left' }}
                  >
                    {darkMode ? <Sun size={18} color="#F59E0B" /> : <Moon size={18} color="var(--primary)" />}
                    <span>{darkMode ? 'Switch to Light Theme' : 'Switch to Dark Theme'}</span>
                  </button>
                </nav>
              </div>

              <div style={{ paddingTop: '1.25rem', borderTop: '1px solid var(--border)' }}>
                {currentUser ? (
                  <button onClick={() => { setIsMobileMenuOpen(false); handleLogout(); }} className="btn btn-secondary" style={{ width: '100%', color: 'var(--error)', gap: '0.5rem', justifyContent: 'center' }}>
                    <LogOut size={18} /> Logout
                  </button>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    <Link to="/login" onClick={() => setIsMobileMenuOpen(false)} className="btn btn-secondary" style={{ textAlign: 'center', width: '100%' }}>Log in</Link>
                    <Link to="/register" onClick={() => setIsMobileMenuOpen(false)} className="btn btn-primary" style={{ textAlign: 'center', width: '100%' }}>Sign up</Link>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <DraftTossModal isOpen={isDraftTossOpen} onClose={() => setIsDraftTossOpen(false)} />
    </header>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pathname]);
  return null;
}

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <div className="min-h-screen" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
        <Header />
        
        <main style={{ flex: 1, padding: '1.5rem 0' }}>
          <ErrorBoundary>
            <Routes>
              {/* Public Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/" element={<UploadPage />} />
              <Route path="/template" element={<TemplatePage />} />
              <Route path="/plan" element={<PlanPage />} />
              <Route path="/processing" element={<ProcessingPage />} />
              <Route path="/preview" element={<PreviewPage />} />

              {/* Protected Routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="/batch" element={<BatchUploadPage />} />
                <Route path="/report" element={<ReportPage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/profile" element={<ProfilePage />} />
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            <ToastContainer />
          </ErrorBoundary>
        </main>
        
        <Footer />
      </div>
    </BrowserRouter>
  );
}

export default App;
