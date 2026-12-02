"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  AuthResponse,
  getSentinelPortalUrl,
  loginWithCredentials,
  validateSsoSession,
} from "../lib/api";
import { APP_CONFIG } from "../lib/appConfig";

export type AuthStatus = "checking" | "authenticated" | "unauthenticated";

export interface AuthNotice {
  type: "info" | "success" | "error";
  text: string;
}

interface AuthContextValue {
  authStatus: AuthStatus;
  isSsoHandoff: boolean;
  hasActiveSession: boolean;
  hasPendingSso: boolean;
  user: AuthResponse | null;
  ssoToken: string | null;
  origin: string;
  notice: AuthNotice | null;
  clearNotice: () => void;
  setNotice: (notice: AuthNotice | null) => void;
  buildSsoLoginUrl: (email?: string) => string;
  startSsoRedirect: (email?: string) => void;
  loginWithSentinel: () => Promise<void>;
  loginWithAppCredentials: (email: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const LAST_ACTIVITY_KEY = "sentinel_last_activity";
const SESSION_EXPIRES_AT_KEY = "sentinel_app_session_expires_at";
const SSO_INITIATED_KEY = "sentinel_sso_initiated";
const SESSION_WINDOW_MS = 30 * 60 * 1000;

function isSessionWindowActive(): boolean {
  if (typeof window === "undefined") return false;
  const expiresAt = Number(localStorage.getItem(SESSION_EXPIRES_AT_KEY) || "0");
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [authStatus, setAuthStatus] = useState<AuthStatus>("checking");
  const [isSsoHandoff, setIsSsoHandoff] = useState(false);
  const [hasActiveSession, setHasActiveSession] = useState(false);
  const [hasPendingSso, setHasPendingSso] = useState(false);
  const [user, setUser] = useState<AuthResponse | null>(null);
  const [ssoToken, setSsoToken] = useState<string | null>(null);
  const [portalUrl, setPortalUrl] = useState("https://web-beta-orcin-33.vercel.app");
  const [origin, setOrigin] = useState(APP_CONFIG.defaultOrigin);
  const [notice, setNotice] = useState<AuthNotice | null>(null);

  const pendingSsoRef = useRef<{ userId?: number; token?: string } | null>(null);

  const initialQueryRef = useRef<{
    userId: string | null;
    token: string | null;
    mode: string | null;
    parsed: boolean;
  }>({ userId: null, token: null, mode: null, parsed: false });

  useEffect(() => {
    setPortalUrl(getSentinelPortalUrl());
    const currentOrigin =
      typeof window !== "undefined" && window.location.origin
        ? window.location.origin
        : APP_CONFIG.defaultOrigin;
    setOrigin(currentOrigin);

    if (!initialQueryRef.current.parsed) {
      const urlParams = new URLSearchParams(window.location.search);
      initialQueryRef.current = {
        userId: urlParams.get("ssoUserId") || urlParams.get("userId"),
        token: urlParams.get("ssoToken"),
        mode: urlParams.get("mode"),
        parsed: true,
      };
    }

    const { userId: queryUserId, token: queryToken, mode } = initialQueryRef.current;
    const hasQuerySso = Boolean(queryUserId || queryToken);
    const activeWindow = isSessionWindowActive();
    setHasActiveSession(activeWindow);

    const parsedQueryUserId = queryUserId ? Number(queryUserId) : undefined;
    const safeQueryUserId =
      parsedQueryUserId !== undefined && Number.isFinite(parsedQueryUserId) && parsedQueryUserId > 0
        ? parsedQueryUserId
        : undefined;

    if (mode === "login" && !hasQuerySso) {
      localStorage.removeItem("sentinel_sso_userId");
      localStorage.removeItem("sentinel_sso_token");
      localStorage.removeItem(LAST_ACTIVITY_KEY);
      setUser(null);
      setSsoToken(null);
      setAuthStatus("unauthenticated");
      return;
    }

    if (hasQuerySso) {
      const initiatedFromApp = sessionStorage.getItem(SSO_INITIATED_KEY) === "1";
      sessionStorage.removeItem(SSO_INITIATED_KEY);
      window.history.replaceState({}, document.title, window.location.pathname);

      if (!initiatedFromApp && queryToken) {
        // Launched from User Dashboard: route to "/" so the user sees either
        // (App Login + Login with Sentinel) on first access / expired session,
        // or (Login with Sentinel only) while within the 30-minute session window.
        pendingSsoRef.current = { userId: safeQueryUserId, token: queryToken };
        setHasPendingSso(true);
        setIsSsoHandoff(false);
        setUser(null);
        setSsoToken(null);
        setAuthStatus("unauthenticated");
        return;
      }
      setIsSsoHandoff(true);
    }

    const targetUserId = queryUserId || localStorage.getItem("sentinel_sso_userId");
    const parsedTargetUserId = targetUserId ? Number(targetUserId) : undefined;
    const safeTargetUserId =
      parsedTargetUserId !== undefined && Number.isFinite(parsedTargetUserId) && parsedTargetUserId > 0
        ? parsedTargetUserId
        : undefined;
    const targetToken = queryToken || localStorage.getItem("sentinel_sso_token") || undefined;

    let cancelled = false;

    if (targetToken && (hasQuerySso || activeWindow)) {
      validateSsoSession(
        safeTargetUserId,
        targetToken,
        APP_CONFIG.clientId,
        currentOrigin,
        APP_CONFIG.appNameParam
      )
        .then((res) => {
          if (cancelled) return;
          if (res.success) {
            setUser({ ...res, authMode: "sso" });
            const resolvedUserId = res.userId ?? safeTargetUserId;
            const resolvedToken = targetToken || res.ssoToken || null;
            setSsoToken(resolvedToken);
            if (resolvedUserId) {
              localStorage.setItem("sentinel_sso_userId", String(resolvedUserId));
            }
            if (resolvedToken) {
              localStorage.setItem("sentinel_sso_token", resolvedToken);
            }
            const now = Date.now();
            localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
            localStorage.setItem(SESSION_EXPIRES_AT_KEY, String(now + SESSION_WINDOW_MS));
            setHasActiveSession(true);
            setAuthStatus("authenticated");
            if (hasQuerySso) {
              setNotice({ type: "success", text: "Single Sign-On (SSO) Session Active." });
              if (window.location.pathname === "/") {
                router.replace("/dashboard");
              }
            }
          } else {
            localStorage.removeItem("sentinel_sso_userId");
            localStorage.removeItem("sentinel_sso_token");
            localStorage.removeItem(LAST_ACTIVITY_KEY);
            localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
            setHasActiveSession(false);
            setUser(null);
            setSsoToken(null);
            setIsSsoHandoff(false);
            setAuthStatus("unauthenticated");
            if (
              hasQuerySso ||
              res.accessDenied ||
              (res.message &&
                (res.message.toLowerCase().includes("permission") ||
                  res.message.toLowerCase().includes("access denied")))
            ) {
              setNotice({
                type: "error",
                text: res.message || "Your sign-in session couldn't be verified. Please sign in again.",
              });
            }
          }
        })
        .catch(() => {
          if (cancelled) return;
          localStorage.removeItem("sentinel_sso_userId");
          localStorage.removeItem("sentinel_sso_token");
          localStorage.removeItem(LAST_ACTIVITY_KEY);
          setUser(null);
          setSsoToken(null);
          setAuthStatus("unauthenticated");
          setIsSsoHandoff(false);
          if (hasQuerySso) {
            setNotice({
              type: "error",
              text: "We couldn't connect to the sign-in service right now. Please try again in a moment.",
            });
          }
        });
    } else {
      localStorage.removeItem("sentinel_sso_userId");
      localStorage.removeItem("sentinel_sso_token");
      localStorage.removeItem(LAST_ACTIVITY_KEY);
      if (hasQuerySso) {
        window.history.replaceState({}, document.title, window.location.pathname);
        setNotice({
          type: "error",
          text: "Missing SSO session token. Please sign in again via Sentinel Security.",
        });
      }
      setIsSsoHandoff(false);
      setAuthStatus("unauthenticated");
    }

    return () => {
      cancelled = true;
    };
  }, [router]);

  const buildSsoLoginUrl = useCallback(
    (email?: string) => {
      const redirectTarget =
        origin ||
        (typeof window !== "undefined" && window.location.origin
          ? window.location.origin
          : APP_CONFIG.defaultOrigin);
      const emailParam = email ? `&email=${encodeURIComponent(email)}` : "";
      return `${portalUrl}/login?client_id=${APP_CONFIG.clientId}&redirect_uri=${encodeURIComponent(
        redirectTarget
      )}&app_name=${encodeURIComponent(APP_CONFIG.appNameParam)}${emailParam}`;
    },
    [origin, portalUrl]
  );

  const startSsoRedirect = useCallback(
    (email?: string) => {
      try {
        sessionStorage.setItem(SSO_INITIATED_KEY, "1");
      } catch {}
      const targetUrl = buildSsoLoginUrl(email);
      window.location.href = targetUrl;
    },
    [buildSsoLoginUrl]
  );

  const completeAuthenticatedSession = useCallback(
    (res: AuthResponse, fallbackUserId?: number, fallbackToken?: string) => {
      const resolvedUserId = res.userId ?? fallbackUserId;
      const resolvedToken = fallbackToken || res.ssoToken || null;
      setUser({ ...res, authMode: "sso" });
      setSsoToken(resolvedToken);
      if (resolvedUserId) {
        localStorage.setItem("sentinel_sso_userId", String(resolvedUserId));
      }
      if (resolvedToken) {
        localStorage.setItem("sentinel_sso_token", resolvedToken);
      }
      const now = Date.now();
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
      localStorage.setItem(SESSION_EXPIRES_AT_KEY, String(now + SESSION_WINDOW_MS));
      pendingSsoRef.current = null;
      setHasPendingSso(false);
      setHasActiveSession(true);
      setAuthStatus("authenticated");
      setNotice({ type: "success", text: "Single Sign-On (SSO) Session Active." });
      router.replace("/dashboard");
    },
    [router]
  );

  const loginWithSentinel = useCallback(async () => {
    const pending = pendingSsoRef.current;
    if (pending?.token) {
      setIsSsoHandoff(true);
      try {
        const res = await validateSsoSession(
          pending.userId,
          pending.token,
          APP_CONFIG.clientId,
          origin,
          APP_CONFIG.appNameParam
        );
        if (res.success) {
          completeAuthenticatedSession(res, pending.userId, pending.token);
          return;
        }
        setNotice({
          type: "error",
          text: res.message || "Your sign-in session couldn't be verified. Please sign in again.",
        });
      } catch {
        setNotice({
          type: "error",
          text: "We couldn't connect to the sign-in service right now. Please try again in a moment.",
        });
      } finally {
        setIsSsoHandoff(false);
      }
      return;
    }
    startSsoRedirect();
  }, [completeAuthenticatedSession, origin, startSsoRedirect]);

  const loginWithAppCredentials = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; message?: string }> => {
      try {
        const loginRes = await loginWithCredentials(email.trim(), password);
        if (!loginRes.success) {
          return { ok: false, message: loginRes.message || "Invalid email or password." };
        }
        if (loginRes.mfaRequired || !loginRes.ssoToken) {
          return {
            ok: false,
            message: "Multi-factor verification is required. Please use Sign in with Sentinel Security.",
          };
        }
        const validateRes = await validateSsoSession(
          loginRes.userId,
          loginRes.ssoToken,
          APP_CONFIG.clientId,
          origin,
          APP_CONFIG.appNameParam
        );
        if (!validateRes.success) {
          return {
            ok: false,
            message: validateRes.message || "You do not have permission to access this application.",
          };
        }
        completeAuthenticatedSession(validateRes, loginRes.userId, loginRes.ssoToken);
        return { ok: true };
      } catch {
        return {
          ok: false,
          message: "Unable to reach the authentication service. Please try again.",
        };
      }
    },
    [completeAuthenticatedSession, origin]
  );

  const logout = useCallback(() => {
    localStorage.removeItem("sentinel_sso_userId");
    localStorage.removeItem("sentinel_sso_token");
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    setUser(null);
    setSsoToken(null);
    setAuthStatus("unauthenticated");
    setNotice({ type: "info", text: `Logged out from ${APP_CONFIG.brandPortal}.` });
    router.replace("/");
  }, [router]);

  const clearNotice = useCallback(() => setNotice(null), []);

  // Auto-logout after 30 minutes of inactivity using throttled persistent wall-clock timestamp
  useEffect(() => {
    if (authStatus !== "authenticated") return;

    const INACTIVITY_MS = 30 * 60 * 1000;
    const THROTTLE_MS = 15 * 1000;
    let lastTouchAt = Date.now();
    localStorage.setItem(LAST_ACTIVITY_KEY, String(lastTouchAt));

    const handleExpired = () => {
      localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
      setHasActiveSession(false);
      logout();
      setNotice({
        type: "info",
        text: "Session expired after 30 minutes of inactivity. Please sign in again via Sentinel Security.",
      });
    };

    const touchActivity = () => {
      const now = Date.now();
      if (now - lastTouchAt < THROTTLE_MS) return;
      const stored = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || "0");
      if (stored && now - stored >= INACTIVITY_MS) {
        handleExpired();
        return;
      }
      lastTouchAt = now;
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    };

    const checkExpiry = () => {
      const stored = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || String(lastTouchAt));
      if (Date.now() - stored >= INACTIVITY_MS) {
        handleExpired();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkExpiry();
      }
    };

    const checkInterval = setInterval(checkExpiry, 30000);
    const events = ["mousemove", "mousedown", "keydown", "scroll", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, touchActivity, { passive: true }));
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearInterval(checkInterval);
      events.forEach((ev) => window.removeEventListener(ev, touchActivity));
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [authStatus, logout]);

  return (
    <AuthContext.Provider
      value={{
        authStatus,
        isSsoHandoff,
        hasActiveSession,
        hasPendingSso,
        user,
        ssoToken,
        origin,
        notice,
        clearNotice,
        setNotice,
        buildSsoLoginUrl,
        startSsoRedirect,
        loginWithSentinel,
        loginWithAppCredentials,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
