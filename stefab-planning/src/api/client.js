/**
 * Production API Client for Stefab Smart Planning API.
 * Uses native fetch for zero extra dependency overhead.
 * Handles JWT Bearer authorization, automatic token refresh, and JSON parsing.
 */

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

let isRefreshing = false;
let refreshSubscribers = [];

function subscribeTokenRefresh(cb) {
  refreshSubscribers.push(cb);
}

function onRefreshed(token) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

export async function apiClient(endpoint, options = {}) {
  const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${endpoint}`;
  const token = localStorage.getItem('stefab_access_token');

  const headers = {
    'Accept': 'application/json',
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers,
  };

  try {
    let response = await fetch(url, config);

    // Handle 401 Unauthorized with Automatic Refresh
    if (response.status === 401 && !options._retry) {
      const refreshToken = localStorage.getItem('stefab_refresh_token');

      if (!refreshToken) {
        localStorage.removeItem('stefab_access_token');
        localStorage.removeItem('stefab_refresh_token');
        localStorage.removeItem('stefab_user');
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        throw new Error('Session expired. Please log in again.');
      }

      if (isRefreshing) {
        return new Promise((resolve) => {
          subscribeTokenRefresh((newToken) => {
            headers['Authorization'] = `Bearer ${newToken}`;
            resolve(fetch(url, { ...config, headers }));
          });
        }).then((res) => res.json());
      }

      isRefreshing = true;
      try {
        const refreshRes = await fetch(`${BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });

        if (refreshRes.ok) {
          const refreshData = await refreshRes.json();
          localStorage.setItem('stefab_access_token', refreshData.access_token);
          localStorage.setItem('stefab_refresh_token', refreshData.refresh_token);
          onRefreshed(refreshData.access_token);

          headers['Authorization'] = `Bearer ${refreshData.access_token}`;
          response = await fetch(url, { ...config, headers, _retry: true });
        } else {
          localStorage.clear();
          window.location.href = '/login';
          throw new Error('Refresh token invalid');
        }
      } catch (err) {
        localStorage.clear();
        window.location.href = '/login';
        throw err;
      } finally {
        isRefreshing = false;
      }
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: response.statusText }));
      const errorMsg = errorData.detail || `Request failed with status ${response.status}`;
      const err = new Error(errorMsg);
      err.status = response.status;
      err.data = errorData;
      throw err;
    }

    // Return blob if response is downloadable file
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('text/csv')) {
      return response.blob();
    }

    return await response.json();
  } catch (error) {
    throw error;
  }
}

export default apiClient;
