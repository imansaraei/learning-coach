export interface User {
  id: string;
  username: string;
  createdAt: string;
  lastLogin?: string;
  mustChangePassword: boolean;
  role: 'user' | 'admin';
  /** Set at sign-in: whether the admin has given this user a Gemini key. */
  hasGeminiKey?: boolean;
  /** Admin user list only: last 4 characters of the user's Gemini key, or null. */
  geminiKeyLast4?: string | null;
}

export interface AuthState {
  currentUser: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
}
