import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { GoogleOAuthProvider } from '@react-oauth/google';

const GOOGLE_CLIENT_ID = '300971481997-4oda866ud8avuj2a1n9buqe8l99c286t.apps.googleusercontent.com';

try {
  const stored = JSON.parse(localStorage.getItem('ai-doc-formatter-session') || '{}');
  if (stored?.state?.darkMode) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
} catch {}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <App />
    </GoogleOAuthProvider>
  </StrictMode>,
)
