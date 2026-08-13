import React, { useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient } from '../api/client';
import { Loader2 } from 'lucide-react';

const ProtectedRoute: React.FC = () => {
  const { currentUser, setCurrentUser, logoutUser } = useAppStore();
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    const verifyAuth = async () => {
      try {
        const user = await apiClient.getMe();
        if (user) {
          setCurrentUser(user);
        } else {
          logoutUser();
        }
      } catch (error) {
        logoutUser();
      } finally {
        setIsChecking(false);
      }
    };
    verifyAuth();
  }, [setCurrentUser, logoutUser]);

  if (isChecking) {
    return (
      <div style={{ height: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 className="spinner" size={32} color="var(--accent)" />
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
