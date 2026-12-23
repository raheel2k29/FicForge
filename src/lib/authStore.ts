"use client";

export type UserRole =
  | "USER"
  | "ADMIN"
  | "SUPER_ADMIN"
  | "MODERATOR"
  // Legacy backward-compat aliases:
  | "CREATOR"
  | "READER";

export interface UserSession {
  id: string;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  avatarUrl: string;
  sparksBalance: number;
  membershipTier: "FREE" | "SUPPORTER" | "PLUS" | "ELITE";
  membershipPlan?: string;
  commentMutedUntil?: string | null;
  commentMuteReason?: string | null;
  commentMutedIndefinite?: boolean;
}

export const AUTH_STORAGE_KEY = "ficforge_auth_session_v1";
export const LEGACY_AUTH_STORAGE_KEY = "ficforge_user_session_v1";
export const ADMIN_STORAGE_KEY = "ficforge_admin_session_v1";
export const AUTH_CHANNEL_NAME = "ficforge_auth_channel";

export function broadcastAuthEvent(type: "LOGIN" | "LOGOUT"): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    channel.postMessage({ type, ts: Date.now() });
    channel.close();
  } catch {}
}

export function saveLocalAuthState(user: UserSession, includeAdminKey = false): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
  localStorage.setItem(LEGACY_AUTH_STORAGE_KEY, JSON.stringify(user));
  if (includeAdminKey || isUserAdmin(user)) {
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(ADMIN_STORAGE_KEY);
  }
  syncClientAuthCookie(true);
  window.dispatchEvent(new Event("ficforge_auth_changed"));
}

export function clearLocalAuthState(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
  localStorage.removeItem(ADMIN_STORAGE_KEY);
  localStorage.removeItem("ficforge_auth_session");
  localStorage.removeItem("ficforge_user_session");
  syncClientAuthCookie(false);
  window.dispatchEvent(new Event("ficforge_auth_changed"));
}

/**
 * Standard Demo User: Valerius Frost (Author & Reader in ONE Account)
 * Every FicForge account can both read and write!
 */
export const DEMO_USER: UserSession = {
  id: "user-creator-demo",
  name: "Valerius Frost",
  username: "valerius_f",
  email: "valerius@ficforge.org",
  role: "USER",
  avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
  sparksBalance: 450,
  membershipTier: "PLUS",
};

// Aliases for any legacy import compatibility
export const DEMO_CREATOR = DEMO_USER;
export const DEMO_READER = DEMO_USER;

/**
 * Dedicated Admin User: Platform Administrator for /admin
 */
export const DEMO_ADMIN: UserSession = {
  id: "admin-master-01",
  name: "FicForge Staff Admin",
  username: "admin_forge",
  email: "admin@ficforge.org",
  role: "SUPER_ADMIN",
  avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
  sparksBalance: 9999,
  membershipTier: "ELITE",
};

export function syncClientAuthCookie(hasAuth: boolean): void {
  if (typeof document === "undefined") return;
  if (hasAuth) {
    document.cookie = "ficforge_client_auth=1; path=/; max-age=2592000; SameSite=Lax";
  } else {
    document.cookie = "ficforge_client_auth=; path=/; max-age=0; SameSite=Lax";
  }
}

export function getCurrentUser(): UserSession | null {
  if (typeof window === "undefined") return null;

  try {
    const stored =
      localStorage.getItem(AUTH_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_AUTH_STORAGE_KEY);
    if (!stored) {
      syncClientAuthCookie(false);
      return null;
    }
    const parsed = JSON.parse(stored);
    if (parsed && parsed.username) {
      syncClientAuthCookie(true);
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isAuthenticated(): boolean {
  return getCurrentUser() !== null;
}

/**
 * Check if a session has administrative / moderation privileges
 */
export function isUserAdmin(user: UserSession | null): boolean {
  if (!user) return false;
  return user.role === "ADMIN" || user.role === "SUPER_ADMIN" || user.role === "MODERATOR";
}

/**
 * Any authenticated user can create stories and manuscripts (Universal Account)
 */
export function canCreateStories(user: UserSession | null): boolean {
  return user !== null;
}

/**
 * Authoritative check if user can edit, add chapters to, or delete a story.
 * Only granted if:
 * 1. User is the author of this story (username or id match), OR
 * 2. User is an Administrator
 * 
 * Non-authors and logged-out guests ALWAYS return false!
 */
export function canManageStory(
  user: UserSession | null,
  storyAuthorUsername?: string,
  storyAuthorId?: string
): boolean {
  if (!user) return false;
  if (isUserAdmin(user)) return true;

  if (storyAuthorId && user.id === storyAuthorId) return true;
  if (
    storyAuthorUsername &&
    user.username.trim().toLowerCase() === storyAuthorUsername.trim().toLowerCase()
  ) {
    return true;
  }

  return false;
}

export function canManageChapter(
  user: UserSession | null,
  storyAuthorUsername?: string,
  storyAuthorId?: string
): boolean {
  return canManageStory(user, storyAuthorUsername, storyAuthorId);
}

/**
 * Standard user login (Universal Account - Readers are Creators, Creators are Readers)
 */
export function loginUser(email: string, usernameOrName?: string): UserSession {
  const fallbackUsername = email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "_");
  const username = usernameOrName?.trim().replace(/\s+/g, "_") || fallbackUsername;
  const name = usernameOrName?.trim() || username;
  const session: UserSession = {
    id: `user-${Date.now()}`,
    name,
    username,
    email,
    role: "USER",
    avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
    sparksBalance: 250,
    membershipTier: "FREE",
  };

  if (typeof window !== "undefined") {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    localStorage.setItem(LEGACY_AUTH_STORAGE_KEY, JSON.stringify(session));
    syncClientAuthCookie(true);
    window.dispatchEvent(new Event("ficforge_auth_changed"));

    // Server-side HTTP-only session cookie sync
    fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, username, role: "USER" }),
    }).catch(console.error);
  }

  return session;
}

export async function loginUserAsync(
  identifier: string,
  options?: { username?: string; password?: string; isRegister?: boolean }
): Promise<UserSession> {
  const cleanId = identifier.trim();
  const isEmail = cleanId.includes("@");
  const payload = {
    email: isEmail ? cleanId : "",
    username: options?.username?.trim() || (!isEmail ? cleanId.replace(/^@/, "") : ""),
    password: options?.password || "",
    isRegister: Boolean(options?.isRegister),
  };

  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.user) {
    clearLocalAuthState();
    const err = new Error(data?.message || "Login failed.");
    (err as any).isSuspended = Boolean(data?.isSuspended);
    (err as any).suspendedUntil = data?.suspendedUntil;
    (err as any).reason = data?.reason;
    throw err;
  }

  saveLocalAuthState(data.user);
  broadcastAuthEvent("LOGIN");
  return data.user;
}

export function loginAsDemoUser(): UserSession {
  if (typeof window !== "undefined") {
    saveLocalAuthState(DEMO_USER);
    broadcastAuthEvent("LOGIN");

    // Server-side HTTP-only session cookie sync
    fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ isDemo: true }),
    }).catch(console.error);
  }
  return DEMO_USER;
}

export async function loginAsDemoUserAsync(): Promise<UserSession> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ isDemo: true }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.user) {
    clearLocalAuthState();
    const err = new Error(data?.message || "Login failed.");
    (err as any).isSuspended = Boolean(data?.isSuspended);
    (err as any).suspendedUntil = data?.suspendedUntil;
    (err as any).reason = data?.reason;
    throw err;
  }

  saveLocalAuthState(data.user);
  broadcastAuthEvent("LOGIN");
  return data.user;
}

export const loginAsDemoCreator = loginAsDemoUser;
export const loginAsDemoReader = loginAsDemoUser;

/**
 * Verified Staff / Admin Portal Login for /admin
 */
export async function loginAsAdminAsync(
  adminKey: string,
  password: string
): Promise<UserSession> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      isAdmin: true,
      adminKey: adminKey.trim(),
      password,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !data?.user) {
    clearLocalAuthState();
    throw new Error(data?.message || "Invalid Staff ID or Master Security Key.");
  }

  saveLocalAuthState(data.user, true);
  broadcastAuthEvent("LOGIN");
  return data.user;
}

export async function logoutUserAsync(): Promise<void> {
  if (typeof window !== "undefined") {
    clearLocalAuthState();
    broadcastAuthEvent("LOGOUT");
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
    } catch (err) {
      console.warn("Async logout cookie clearance warning:", err);
    }
  }
}

export function logoutUser(): void {
  void logoutUserAsync();
}

/**
 * Reconciles the local user session from the server's HTTP-only cookie
 */
export async function syncServerSession(): Promise<UserSession | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/api/auth/session", {
      cache: "no-store",
      credentials: "include",
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.authenticated && data?.user) {
        saveLocalAuthState(data.user);
        return data.user;
      } else {
        clearLocalAuthState();
        return null;
      }
    }
  } catch (err) {
    console.warn("Could not sync session with server:", err);
  }
  return getCurrentUser();
}
