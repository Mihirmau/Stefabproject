import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { loginUser, getMe } from '../api/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('stefab_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('stefab_access_token'));
  const [loading, setLoading] = useState(true);

  // Restore and verify user session on mount
  useEffect(() => {
    async function verifySession() {
      const storedToken = localStorage.getItem('stefab_access_token');
      if (storedToken) {
        try {
          const profile = await getMe();
          setUser(profile);
          localStorage.setItem('stefab_user', JSON.stringify(profile));
        } catch (err) {
          console.warn('Session verification failed:', err);
          // Token invalid, clear state
          setUser(null);
          setToken(null);
          localStorage.removeItem('stefab_access_token');
          localStorage.removeItem('stefab_refresh_token');
          localStorage.removeItem('stefab_user');
        }
      }
      setLoading(false);
    }

    verifySession();
  }, []);

  const login = useCallback(async (email, password) => {
    setLoading(true);
    try {
      const data = await loginUser(email, password);
      localStorage.setItem('stefab_access_token', data.access_token);
      localStorage.setItem('stefab_refresh_token', data.refresh_token);

      const userProfile = {
        email: data.email,
        full_name: data.full_name,
        role: data.role,
      };

      setUser(userProfile);
      setToken(data.access_token);
      localStorage.setItem('stefab_user', JSON.stringify(userProfile));
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message || 'Login failed' };
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('stefab_access_token');
    localStorage.removeItem('stefab_refresh_token');
    localStorage.removeItem('stefab_user');
    window.location.href = '/login';
  }, []);

  const hasRole = useCallback(
    (roles) => {
      if (!user) return false;
      if (!roles || roles.length === 0) return true;
      return roles.includes(user.role);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        role: user?.role || null,
        loading,
        login,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
