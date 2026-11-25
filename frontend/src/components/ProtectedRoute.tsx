import React, { useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient } from '../api/client';
import { Loader2 } from 'lucide-react';

const ProtectedRoute: React.FC = () => {
  const { currentUser, setCurrentUser, logoutUser } = useAppStore();
  // Render immediately if a cached user exists; revalidate in the background
  const [isChecking, setIsChecking] = useState(!currentUser);

  useEffect(() => {
    let mounted = true;
    const verifyAuth = async () => {
      try {
        const user = await apiClient.getMe();
        if (!mounted) return;
        if (user) {
          setCurrentUser(user);
        } else if (user === null) {
          // Explicit 401/403 from server -> session is invalid
          logoutUser();
        }
        // If user === undefined (network error / cold-start timeout), keep cached session
      } finally {
        if (mounted) setIsChecking(false);
      }
    };
    verifyAuth();
    return () => { mounted = false; };
  }, [setCurrentUser, logoutUser]);

  if (isChecking) {
    return (
      <div style={{ height: '80dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 className="spin" size={32} color="var(--accent)" />
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
