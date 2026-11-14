import apiClient from './client';

// Default to same-origin /api (proxied to FastAPI); override with VITE_API_URL.
const BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export async function loginUser(email, password, displayName) {
  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, display_name: displayName ?? null }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({ detail: 'Authentication failed' }));
    throw new Error(errData.detail || 'Invalid email or password');
  }

  return response.json();
}

export function getMe() {
  return apiClient('/auth/me');
}

export function logoutUser() {
  // Best-effort audit entry; the client discards its tokens regardless.
  return apiClient('/auth/logout', { method: 'POST' }).catch(() => null);
}

export function uploadOrdersFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  return apiClient('/upload/orders', {
    method: 'POST',
    body: formData,
  });
}

export function uploadInventoryFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  return apiClient('/upload/inventory', {
    method: 'POST',
    body: formData,
  });
}

export function getImportHistory(limit = 20) {
  return apiClient(`/upload/history?limit=${limit}`);
}
