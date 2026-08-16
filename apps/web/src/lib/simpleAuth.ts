export const AUTH_TOKEN_KEY = 'phoxsee_auth_token';
export const AUTH_USER_KEY = 'phoxsee_auth_user';

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setAuthSession(token: string, user?: { email?: string; role?: string } | null): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  if (user) {
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    localStorage.setItem('user', JSON.stringify(user));
  }
  window.dispatchEvent(new Event('phoxsee-auth-changed'));
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  localStorage.removeItem('user');
  window.dispatchEvent(new Event('phoxsee-auth-changed'));
}

export function getAuthHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

