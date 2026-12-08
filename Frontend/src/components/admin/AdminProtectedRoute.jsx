import React from 'react';
import { Navigate } from 'react-router-dom';
import { AdminAuthService } from '@/services/adminAuth';

export default function AdminProtectedRoute({ children }) {
  const isAuth = AdminAuthService.isAuthenticated();

  if (!isAuth) {
    return <Navigate to="/admin/login" replace />;
  }

  return children;
}
