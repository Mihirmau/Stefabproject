import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, Lock } from 'lucide-react';

export function ProtectedRoute({ children, allowedRoles = null }) {
  const { isAuthenticated, user, loading, hasRole } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-10 h-10 border-3 border-navy-900 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-gray-500 font-medium">Verifying credentials...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !hasRole(allowedRoles)) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="card p-8 max-w-md text-center">
          <div className="w-12 h-12 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-center mx-auto mb-4 text-amber-600">
            <Lock size={22} />
          </div>
          <h2 className="text-base font-bold text-gray-900 mb-1">Access Restricted</h2>
          <p className="text-xs text-gray-500 mb-4 leading-relaxed">
            Your current role (<span className="font-semibold text-navy-900">{user?.role}</span>) does not have authorization to view this module.
          </p>
          <div className="text-xs text-gray-400 bg-gray-50 p-2.5 rounded-lg border border-gray-100">
            Required: <span className="font-mono text-gray-700">{allowedRoles.join(' | ')}</span>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

export default ProtectedRoute;
