import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom';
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
import { Footer } from './components/Footer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Settings as SettingsIcon, History, Info, Files, LogOut, User } from 'lucide-react';
import { useAppStore } from './store/session';
import { apiClient } from './api/client';

function Header() {
  const { currentUser, logoutUser } = useAppStore();
  const navigate = useNavigate();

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
      backgroundColor: 'white', 
      borderBottom: '1px solid var(--border)',
      padding: '0.85rem 2rem',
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
            <DocTerLogo size="md" />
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
                <Files size={16} color="#7C3AED" /> Batch Mode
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
                <History size={16} color="var(--accent)" /> My Library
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
                <Info size={16} color="#059669" /> About Us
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
                <User size={16} color="#0EA5E9" /> Profile
              </Link>
            </nav>
          )}
        </div>

        {/* Right Side Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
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
                    background: 'linear-gradient(135deg, #0EA5E9, #7C3AED)',
                    color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '0.85rem', fontWeight: 700
                  }}>
                    {(currentUser.full_name || currentUser.email).charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="header-user-name">{currentUser.full_name || currentUser.email.split('@')[0]}</span>
              </Link>
              <Link to="/settings" className="btn btn-secondary" style={{ padding: '0.55rem', borderRadius: '50%' }} title="Settings">
                <SettingsIcon size={18} />
              </Link>
              <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: '0.55rem', borderRadius: '50%', color: 'var(--error)' }} title="Logout">
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}>Log in</Link>
              <Link to="/register" className="btn btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}>Sign up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Header />
        
        <main style={{ flex: 1, padding: '1.5rem 0' }}>
          <ErrorBoundary>
            <Routes>
              {/* Public Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/about" element={<AboutPage />} />

              {/* Protected Routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="/" element={<UploadPage />} />
                <Route path="/batch" element={<BatchUploadPage />} />
                <Route path="/template" element={<TemplatePage />} />
                <Route path="/plan" element={<PlanPage />} />
                <Route path="/processing" element={<ProcessingPage />} />
                <Route path="/preview" element={<PreviewPage />} />
                <Route path="/report" element={<ReportPage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/profile" element={<ProfilePage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ErrorBoundary>
        </main>
        
        <Footer />
      </div>
    </BrowserRouter>
  );
}

export default App;
