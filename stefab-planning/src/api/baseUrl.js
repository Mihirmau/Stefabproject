/**
 * Resolves the FastAPI backend base URL.
 *
 * - Local dev, Docker and IIS serve the app with a same-origin `/api` proxy
 *   (vite.config.js, nginx.conf, IIS), so `/api` stays the default.
 * - AWS Amplify hosting has no proxy for this app (its VITE_API_URL variable is
 *   scoped to the Amplify Gen 2 backend and never reaches the Vite build), so
 *   the browser talks to the Render backend directly.
 * - An absolute VITE_API_URL override always wins.
 */
export const PRODUCTION_API_URL = 'https://stefabapi.onrender.com';

const configured = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const isAbsolute = /^https?:\/\//i.test(configured);
const onAmplifyHost =
  typeof window !== 'undefined' && /\.amplifyapp\.com$/i.test(window.location.hostname);

const BASE_URL = isAbsolute
  ? configured
  : onAmplifyHost
    ? PRODUCTION_API_URL
    : configured || '/api';

export default BASE_URL;
