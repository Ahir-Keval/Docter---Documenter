import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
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
import { DocTerLogo } from './components/DocTerLogo';
import { Settings as SettingsIcon, History, Info, Files } from 'lucide-react';

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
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
              <Link to="/" style={{ textDecoration: 'none', color: 'inherit' }}>
                <DocTerLogo size="md" />
              </Link>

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
            </div>

            {/* Right Side Action Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Link to="/settings" className="btn btn-secondary" style={{ padding: '0.55rem', borderRadius: '50%' }} title="Settings">
                <SettingsIcon size={18} />
              </Link>
            </div>
          </div>
        </header>
        
        <main style={{ flex: 1, padding: '1.5rem 0' }}>
          <Routes>
            <Route path="/" element={<UploadPage />} />
            <Route path="/batch" element={<BatchUploadPage />} />
            <Route path="/template" element={<TemplatePage />} />
            <Route path="/plan" element={<PlanPage />} />
            <Route path="/processing" element={<ProcessingPage />} />
            <Route path="/preview" element={<PreviewPage />} />
            <Route path="/report" element={<ReportPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        
        <footer style={{ padding: '2rem 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          <p>© 2026 Docter (Documenter). All rights reserved.</p>
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
