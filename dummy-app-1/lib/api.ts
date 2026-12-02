export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://backend-pi68.onrender.com";

export function getSentinelPortalUrl(): string {
  if (process.env.NEXT_PUBLIC_SENTINEL_PORTAL_URL) {
    return process.env.NEXT_PUBLIC_SENTINEL_PORTAL_URL;
  }
  if (typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
    return "http://localhost:3000";
  }
  return "https://web-beta-orcin-33.vercel.app";
}

export interface AuthResponse {
  success: boolean;
  message: string;
  userId?: number;
  email?: string;
  fullName?: string;
  role?: string;
  company?: string;
  subscriptionTier?: string;
  ssoToken?: string;
  mfaEnabled?: boolean;
  mfaRequired?: boolean;
  accessDenied?: boolean;
  authMode?: "sso";
}

async function parseAuthResponse(res: Response, fallbackMessage: string): Promise<AuthResponse> {
  try {
    const json = await res.json();
    const rawMsg = typeof json?.message === "string" ? json.message : "";
    const message = res.status >= 500 && (!rawMsg || rawMsg.includes("No static resource"))
      ? fallbackMessage
      : (rawMsg || fallbackMessage);
    return {
      ...json,
      message,
      accessDenied: res.status === 403,
    };
  } catch {
    return {
      success: false,
      accessDenied: res.status === 403,
      message: fallbackMessage,
    };
  }
}

export async function validateSsoSession(
  userId?: number,
  ssoToken?: string,
  clientId?: string,
  redirectUri?: string,
  appName?: string
): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE_URL}/api/auth/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, ssoToken, clientId, redirectUri, appName }),
  });
  return parseAuthResponse(res, "Your sign-in session couldn't be verified. Please sign in again.");
}

export async function loginWithCredentials(email: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return parseAuthResponse(res, "Invalid email or password.");
}

export async function logoutSsoSession(ssoToken: string): Promise<void> {
  if (!ssoToken) return;
  try {
    await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ssoToken }),
    });
  } catch {
    // Ignore transient network failures during sign-out cleanup
  }
}
