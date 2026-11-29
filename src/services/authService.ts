import { User } from '../types/auth';

const STORAGE_CURRENT_USER = 'learning_coach_current_user_v1';
const STORAGE_SESSION_TOKEN = 'learning_coach_session_token_v1';
const STORAGE_ADMIN_TOKEN = 'learning_coach_admin_token_v1';
// Marks a sign-in made without the server (vite dev); the server ignores it.
const LOCAL_SESSION_TOKEN = 'local';
const LOCAL_USERS_KEY = 'learning_coach_local_users_fallback_v1';

interface LocalUserRecord extends User {
  passwordHash: string;
}

// Simple in-browser SHA-256 hash helper
async function sha256(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getLocalUsers(): LocalUserRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalUsers(users: LocalUserRecord[]): void {
  try {
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
  } catch (e) {
    console.error('Failed to save local users fallback:', e);
  }
}

class AuthService {
  /** The signed-in user. A user saved before sessions existed has no token and counts as signed out. */
  public getCurrentUser(): User | null {
    try {
      const raw = localStorage.getItem(STORAGE_CURRENT_USER);
      return raw && localStorage.getItem(STORAGE_SESSION_TOKEN) ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  /** Saves the user; a token is only replaced when one is given. Passing null signs out locally. */
  public setCurrentUser(user: User | null, token?: string): void {
    if (user) {
      localStorage.setItem(STORAGE_CURRENT_USER, JSON.stringify(user));
      if (token) localStorage.setItem(STORAGE_SESSION_TOKEN, token);
    } else {
      localStorage.removeItem(STORAGE_CURRENT_USER);
      localStorage.removeItem(STORAGE_SESSION_TOKEN);
    }
  }

  /** `Authorization` header for the signed-in reader, so the server can find their Gemini key. */
  public sessionHeaders(): Record<string, string> {
    const token = localStorage.getItem(STORAGE_SESSION_TOKEN);
    return token && token !== LOCAL_SESSION_TOKEN ? { Authorization: `Bearer ${token}` } : {};
  }

  public isAdminLoggedIn(): boolean {
    return Boolean(sessionStorage.getItem(STORAGE_ADMIN_TOKEN));
  }

  private adminHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${sessionStorage.getItem(STORAGE_ADMIN_TOKEN) || ''}` };
  }

  /** An expired admin session: forget the token so the panel asks for the password again. */
  private checkAdminResponse(res: Response): void {
    if (res.status === 401) sessionStorage.removeItem(STORAGE_ADMIN_TOKEN);
  }

  /** Checks the admin password on the server (Cloudflare secret ADMIN_PASSWORD). */
  public async adminLogin(password: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = (await res.json()) as any;
      if (res.ok && data.token) {
        sessionStorage.setItem(STORAGE_ADMIN_TOKEN, data.token);
        return { success: true };
      }
      return { success: false, error: data.message || 'گذرواژه مدیر نادرست است.' };
    } catch {
      return { success: false, error: 'اتصال به سرور برقرار نشد. دوباره امتحان کنید.' };
    }
  }

  public adminLogout(): void {
    fetch('/api/admin/login', { method: 'DELETE', headers: this.adminHeaders() }).catch(() => {});
    sessionStorage.removeItem(STORAGE_ADMIN_TOKEN);
  }

  /** Sets the Gemini key used for one user. The key goes to the server and is never read back. */
  public async adminSetGeminiKey(username: string, apiKey: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/admin/gemini-key', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...this.adminHeaders() },
        body: JSON.stringify({ username, apiKey })
      });
      this.checkAdminResponse(res);
      const data = (await res.json()) as any;
      return res.ok ? { success: true } : { success: false, error: data.message || 'ذخیرهٔ کلید انجام نشد.' };
    } catch {
      return { success: false, error: 'اتصال به سرور برقرار نشد. دوباره امتحان کنید.' };
    }
  }

  public async adminRemoveGeminiKey(username: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/admin/gemini-key?username=${encodeURIComponent(username)}`, {
        method: 'DELETE',
        headers: this.adminHeaders()
      });
      this.checkAdminResponse(res);
      return res.ok;
    } catch {
      return false;
    }
  }

  // --- Admin API operations ---

  public async adminGetUsers(): Promise<User[]> {
    try {
      const res = await fetch('/api/admin/users', {
        headers: this.adminHeaders()
      });
      this.checkAdminResponse(res);
      if (res.status === 401) return [];
      if (res.ok) {
        const data = await res.json() as any;
        if (Array.isArray(data.users)) {
          // Sync to local fallback
          return data.users;
        }
      }
    } catch (e) {
      console.warn('Backend admin users unreachable, using local fallback:', e);
    }

    // Fallback to local storage
    const locals = getLocalUsers();
    return locals.map(({ passwordHash: _, ...u }) => u);
  }

  public async adminCreateUser(
    username: string,
    password: string,
    mustChangePassword: boolean = true
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    const cleanUsername = username.trim().toLowerCase();
    const cleanPassword = password.trim();

    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...this.adminHeaders()
        },
        body: JSON.stringify({
          username: cleanUsername,
          password: cleanPassword,
          mustChangePassword
        })
      });

      this.checkAdminResponse(res);
      if (res.ok) {
        const data = await res.json() as any;
        return { success: true, user: data.user };
      } else {
        const err = await res.json() as any;
        if (err.error !== 'KV_NOT_BOUND') {
          return { success: false, error: err.message || 'خطا در ایجاد کاربر' };
        }
      }
    } catch (e) {
      console.warn('Using local fallback for user creation:', e);
    }

    // Local fallback
    const locals = getLocalUsers();
    if (locals.some((u) => u.username.toLowerCase() === cleanUsername)) {
      return { success: false, error: 'این نام کاربری قبلاً ایجاد شده است.' };
    }

    const newUser: LocalUserRecord = {
      id: crypto.randomUUID(),
      username: cleanUsername,
      passwordHash: await sha256(cleanPassword),
      createdAt: new Date().toISOString(),
      mustChangePassword,
      role: 'user'
    };

    locals.push(newUser);
    saveLocalUsers(locals);

    const { passwordHash: _, ...safeUser } = newUser;
    return { success: true, user: safeUser };
  }

  public async adminResetPassword(
    username: string,
    genericPassword: string = 'Reset@1234'
  ): Promise<{ success: boolean; genericPassword?: string; error?: string }> {
    const cleanUsername = username.trim().toLowerCase();
    const cleanPassword = genericPassword.trim();

    try {
      const res = await fetch('/api/admin/users', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...this.adminHeaders()
        },
        body: JSON.stringify({
          username: cleanUsername,
          genericPassword: cleanPassword
        })
      });

      this.checkAdminResponse(res);
      const data = await res.json() as any;
      if (res.ok) {
        return { success: true, genericPassword: data.genericPassword || cleanPassword };
      }
      if (data.error !== 'KV_NOT_BOUND') {
        return { success: false, error: data.message || 'بازنشانی گذرواژه انجام نشد.' };
      }
    } catch (e) {
      console.warn('Using local fallback for password reset:', e);
    }

    // Local fallback
    const locals = getLocalUsers();
    const idx = locals.findIndex((u) => u.username.toLowerCase() === cleanUsername);
    if (idx === -1) {
      return { success: false, error: 'کاربر یافت نشد.' };
    }

    locals[idx].passwordHash = await sha256(cleanPassword);
    locals[idx].mustChangePassword = true;
    saveLocalUsers(locals);

    return { success: true, genericPassword: cleanPassword };
  }

  public async adminDeleteUser(username: string): Promise<boolean> {
    const cleanUsername = username.trim().toLowerCase();
    try {
      const res = await fetch(`/api/admin/users?username=${encodeURIComponent(cleanUsername)}`, {
        method: 'DELETE',
        headers: this.adminHeaders()
      });
      this.checkAdminResponse(res);
      if (res.ok) return true;
      if (res.status !== 503) return false;
    } catch (e) {
      console.warn('Using local fallback for delete user:', e);
    }

    let locals = getLocalUsers();
    locals = locals.filter((u) => u.username.toLowerCase() !== cleanUsername);
    saveLocalUsers(locals);
    return true;
  }

  // --- User Login & Password operations ---

  public async login(
    username: string,
    password: string
  ): Promise<{ success: boolean; user?: User; mustChangePassword?: boolean; error?: string }> {
    const cleanUsername = username.trim().toLowerCase();
    const cleanPassword = password.trim();

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUsername, password: cleanPassword })
      });

      if (res.ok) {
        const data = await res.json() as any;
        this.setCurrentUser(data.user, data.token);
        return {
          success: true,
          user: data.user,
          mustChangePassword: Boolean(data.mustChangePassword)
        };
      } else {
        const err = await res.json() as any;
        if (err.error !== 'KV_NOT_BOUND') {
          return { success: false, error: err.message || 'نام کاربری یا گذرواژه نادرست است.' };
        }
      }
    } catch (e) {
      console.warn('Backend login unreachable, trying local fallback:', e);
    }

    // Local fallback
    const locals = getLocalUsers();
    const user = locals.find((u) => u.username.toLowerCase() === cleanUsername);
    if (!user) {
      return { success: false, error: 'نام کاربری یا گذرواژه اشتباه است.' };
    }

    const inputHash = await sha256(cleanPassword);
    if (user.passwordHash !== inputHash) {
      return { success: false, error: 'نام کاربری یا گذرواژه اشتباه است.' };
    }

    user.lastLogin = new Date().toISOString();
    saveLocalUsers(locals);

    const { passwordHash: _, ...safeUser } = user;
    this.setCurrentUser(safeUser, LOCAL_SESSION_TOKEN);

    return {
      success: true,
      user: safeUser,
      mustChangePassword: Boolean(user.mustChangePassword)
    };
  }

  public async changePassword(
    username: string,
    oldPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    const cleanUsername = username.trim().toLowerCase();
    const cleanOld = oldPassword.trim();
    const cleanNew = newPassword.trim();

    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanUsername,
          oldPassword: cleanOld,
          newPassword: cleanNew
        })
      });

      if (res.ok) {
        const data = await res.json() as any;
        const user = { ...this.getCurrentUser(), ...data.user };
        this.setCurrentUser(user);
        return { success: true, user };
      } else {
        const err = await res.json() as any;
        if (err.error !== 'KV_NOT_BOUND') {
          return { success: false, error: err.message || 'خطا در تغییر گذرواژه' };
        }
      }
    } catch (e) {
      console.warn('Backend change-password unreachable, using local fallback:', e);
    }

    // Local fallback
    const locals = getLocalUsers();
    const idx = locals.findIndex((u) => u.username.toLowerCase() === cleanUsername);
    if (idx === -1) {
      return { success: false, error: 'کاربر یافت نشد.' };
    }

    const oldHash = await sha256(cleanOld);
    if (locals[idx].passwordHash !== oldHash) {
      return { success: false, error: 'گذرواژه فعلی نادرست است.' };
    }

    locals[idx].passwordHash = await sha256(cleanNew);
    locals[idx].mustChangePassword = false;
    saveLocalUsers(locals);

    const { passwordHash: _, ...safeUser } = locals[idx];
    this.setCurrentUser(safeUser);

    return { success: true, user: safeUser };
  }

  public logout(): void {
    fetch('/api/auth/logout', { method: 'POST', headers: this.sessionHeaders() }).catch(() => {});
    this.setCurrentUser(null);
  }
}

export const authService = new AuthService();
