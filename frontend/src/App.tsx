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
import ProtectedRoute from './components/ProtectedRoute';
import { DocTerLogo } from './components/DocTerLogo';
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
            <nav style={{ display: 'flex', alignItems: 'center', gap: '1.75rem' }}>
              <Link 
                to="/batch" 
                style={{
                  fontSize: '0.92rem', fontWeight: 600, color: 'var(--primary)',
                  textDecoration: 'none', transition: 'color 0.15s ease',
                  display: 'flex', alignItems: 'center', gap: '0.4rem'
                }}
              >
                <Files size={16} color="#7C3AED" /> Batch Mode
              </Link>

              <Link 
                to="/history" 
                style={{
                  fontSize: '0.92rem', fontWeight: 600, color: 'var(--primary)',
                  textDecoration: 'none', transition: 'color 0.15s ease',
                  display: 'flex', alignItems: 'center', gap: '0.4rem'
                }}
              >
                <History size={16} color="var(--accent)" /> My Library
              </Link>

              <Link 
                to="/about" 
                style={{
                  fontSize: '0.92rem', fontWeight: 600, color: 'var(--primary)',
                  textDecoration: 'none', transition: 'color 0.15s ease',
                  display: 'flex', alignItems: 'center', gap: '0.4rem'
                }}
              >
                <Info size={16} color="#059669" /> About Us
              </Link>
            </nav>
          )}
        </div>

        {/* Right Side Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {currentUser ? (
            <>
              <div style={{ 
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                padding: '0.4rem 0.75rem', borderRadius: '20px',
                backgroundColor: 'var(--bg-main)', border: '1px solid var(--border)',
                fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-main)'
              }}>
                <User size={16} color="var(--accent)" />
                {currentUser.email.split('@')[0]}
              </div>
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
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ErrorBoundary>
        </main>
        
        <footer style={{ padding: '2rem 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          <p>© 2026 Docter (Documenter). All rights reserved.</p>
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
