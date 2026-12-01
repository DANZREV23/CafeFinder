import { ApiResponse } from "../types";

const API_URL = '/api';
export const TOKEN_STORAGE_KEY = 'cafefinder_token';
export const USER_STORAGE_KEY = 'cafefinder_user';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {}
}

export function getStoredUser(): any | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: any | null): void {
  try {
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {}
}

export function clearStoredAuth(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {}
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: any;
  constructor(message: string, status: number, code?: string, details?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function fetchApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = { ...options.headers } as Record<string, string>;
  
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  // Attach stored bearer token and x-auth-token header for resilience in iframes and cross-site requests
  const token = getStoredToken();
  if (token) {
    if (!headers['Authorization'] && !headers['authorization']) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (!headers['x-auth-token']) {
      headers['x-auth-token'] = token;
    }
  }

  // Attach anonymous advertising session key for frequency capping & attribution (no PII)
  try {
    if (typeof window !== 'undefined' && !headers['x-ad-session']) {
      let adSid = sessionStorage.getItem('cafefinder_ad_session');
      if (!adSid) {
        adSid = typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `ads_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        sessionStorage.setItem('cafefinder_ad_session', adSid);
      }
      headers['x-ad-session'] = adSid;
    }
  } catch {}

  const normalizedEndpoint = endpoint.startsWith('/api') ? endpoint.slice(4) : endpoint;
  const targetUrl = `${API_URL}${normalizedEndpoint.startsWith('/') ? normalizedEndpoint : `/${normalizedEndpoint}`}`;

  const response = await fetch(targetUrl, {
    ...options,
    headers,
    credentials: 'include',
  });

  let result: any;
  try {
    result = await response.json();
  } catch {
    result = { error: { message: response.statusText || 'Server error' } };
  }

  if (!response.ok) {
    const message = result.error?.message || result.message || 'Something went wrong';
    throw new ApiError(message, response.status, result.error?.code, result.error?.details);
  }

  return result;
}
