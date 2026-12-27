import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const ProtectedRoute = ({ children, requireAdmin = false, requirePermission = null, requireModule = null, requireFeature = null }) => {
  const { user, loading, hasPermission, hasModule, hasFeature, isAdmin, isSuperAdmin, getHomePath } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const storePaths = ['/', '/sell', '/inventory', '/categories', '/promotions', '/resources', '/packages', '/bookings', '/sales-report', '/expenses', '/discounts', '/refunds', '/users', '/customers', '/settings', '/installment-plans', '/installment-payments'];
  if (isSuperAdmin && storePaths.includes(location.pathname) && !requirePermission) {
    return <Navigate to="/platform" replace />;
  }

  if (requirePermission) {
    const perms = Array.isArray(requirePermission) ? requirePermission : [requirePermission];
    if (!perms.some((p) => hasPermission(p))) {
      return <Navigate to={isSuperAdmin ? '/platform' : getHomePath()} replace />;
    }
  } else if (requireAdmin && !isAdmin) {
    return <Navigate to={getHomePath()} replace />;
  }

  if (requireModule) {
    const keys = Array.isArray(requireModule) ? requireModule : [requireModule];
    if (!keys.some((key) => hasModule(key))) {
      return <Navigate to={isSuperAdmin ? '/platform' : getHomePath()} replace />;
    }
  }

  if (requireFeature) {
    const keys = Array.isArray(requireFeature) ? requireFeature : [requireFeature];
    if (!keys.some((key) => hasFeature(key))) {
      return <Navigate to={isSuperAdmin ? '/platform' : getHomePath()} replace />;
    }
  }

  return children;
};

export default ProtectedRoute;
