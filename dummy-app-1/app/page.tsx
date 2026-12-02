"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../components/AuthProvider";
import { SsoVerifyingScreen } from "../components/SsoVerifyingScreen";

export default function HomePage() {
  const router = useRouter();
  const {
    authStatus,
    hasActiveSession,
    isSsoHandoff,
    loginWithSentinel,
    loginWithAppCredentials,
  } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAppLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!email.trim() || !password) {
      setLoginError("Please enter your email and password.");
      return;
    }
    setSubmitting(true);
    const res = await loginWithAppCredentials(email, password);
    setSubmitting(false);
    if (!res.ok) {
      setLoginError(res.message || "Sign-in failed.");
    }
  };

  useEffect(() => {
    if (authStatus === "authenticated") {
      router.replace("/dashboard");
    }
  }, [authStatus, router]);

  if (authStatus === "authenticated") {
    return (
      <SsoVerifyingScreen
        title="Opening HR Dashboard..."
        subtitle="Redirecting to your Acme Corp workspace..."
      />
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "36px" }}>
      {/* Hero + Sign-In Split */}
      <section className="hero-grid" id="top">
        <div style={{ paddingTop: "8px" }}>
          <span className="badge badge-accent" style={{ marginBottom: "14px" }}>
            Sentinel Federated HR Workspace
          </span>
          <h1
            style={{
              fontSize: "34px",
              lineHeight: 1.15,
              margin: "0 0 14px",
              color: "#0f172a",
              fontWeight: 800,
            }}
          >
            Workforce Operations &amp; Employee Governance
          </h1>
          <p
            style={{
              fontSize: "15px",
              lineHeight: 1.65,
              color: "var(--text-secondary)",
              margin: "0 0 24px",
              maxWidth: "540px",
            }}
          >
            Acme Corp Global HR Portal centralizes employee directory records, attendance
            check-ins, and role-gated promotion approvals behind Sentinel Zero-Trust Single Sign-On.
          </p>

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "28px" }}>
            <button
              type="button"
              onClick={() => void loginWithSentinel()}
              disabled={isSsoHandoff}
              className="btn btn-primary"
              style={{ padding: "11px 18px", cursor: "pointer" }}
            >
              {isSsoHandoff ? "Verifying Sentinel SSO..." : "Sign in with Sentinel SSO"}
            </button>
            <a href="#capabilities" className="btn btn-outline" style={{ padding: "11px 18px" }}>
              Explore Capabilities
            </a>
          </div>

          <div className="two-col-grid" style={{ gap: "12px" }}>
            <div className="stat-card">
              <div className="stat-label">Identity Protocol</div>
              <div className="stat-value" style={{ fontSize: "16px" }}>
                Sentinel Zero-Trust SSO
              </div>
              <div className="stat-sub">Multi-factor &amp; push verified</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Access Control</div>
              <div className="stat-value" style={{ fontSize: "16px" }}>
                Role-Based RBAC
              </div>
              <div className="stat-sub">HR / ADMIN vs Standard Self-Service</div>
            </div>
          </div>
        </div>

        {/* Sign In Card */}
        <div className="card" id="signin">
          {!hasActiveSession && (
            <form onSubmit={handleAppLogin} style={{ marginBottom: "18px" }}>
              <h2 style={{ fontSize: "17px", fontWeight: 700, color: "#0f172a", margin: "0 0 6px" }}>
                Acme HR Application Login
              </h2>
              <p style={{ fontSize: "12.5px", color: "var(--text-secondary)", margin: "0 0 14px" }}>
                Sign in with your application credentials or continue with Sentinel SSO.
              </p>

              {loginError && (
                <div
                  role="alert"
                  style={{
                    padding: "9px 12px",
                    marginBottom: "12px",
                    borderRadius: "8px",
                    backgroundColor: "#fef2f2",
                    border: "1px solid #fecaca",
                    color: "#991b1b",
                    fontSize: "12.5px",
                  }}
                >
                  {loginError}
                </div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div>
                  <label
                    htmlFor="app-login-email"
                    style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px", color: "#334155" }}
                  >
                    Work Email
                  </label>
                  <input
                    id="app-login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    autoComplete="email"
                    style={{
                      width: "100%",
                      padding: "9px 11px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <div>
                  <label
                    htmlFor="app-login-password"
                    style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px", color: "#334155" }}
                  >
                    Password
                  </label>
                  <input
                    id="app-login-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    style={{
                      width: "100%",
                      padding: "9px 11px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary"
                  style={{ width: "100%", padding: "10px 14px", marginTop: "4px", cursor: "pointer" }}
                >
                  {submitting ? "Signing in..." : "Sign in to Acme HR"}
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  margin: "16px 0 0",
                  color: "#64748b",
                  fontSize: "11.5px",
                  fontWeight: 600,
                }}
              >
                <span style={{ flex: 1, height: "1px", backgroundColor: "#e2e8f0" }} />
                <span>OR</span>
                <span style={{ flex: 1, height: "1px", backgroundColor: "#e2e8f0" }} />
              </div>
            </form>
          )}

          <div className="card-accent" style={{ padding: "20px", borderRadius: "10px", textAlign: "center" }}>
            <h2 style={{ fontSize: "16px", fontWeight: 700, color: "var(--accent-dark)", margin: "0 0 8px" }}>
              {hasActiveSession ? "Active Sentinel Session (30-Min Window)" : "Enterprise Single Sign-On (SSO)"}
            </h2>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: "0 0 16px" }}>
              {hasActiveSession
                ? "Your session is active within the 30-minute window. Continue directly with Sentinel Security."
                : "Authentication is governed centrally by Sentinel Security with multi-factor verification and 30-minute inactivity protection."}
            </p>
            <button
              type="button"
              onClick={() => void loginWithSentinel()}
              disabled={isSsoHandoff}
              className="btn-sso"
              style={{ width: "100%", cursor: "pointer" }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <span>{isSsoHandoff ? "Verifying Sentinel Session..." : "Login with Sentinel"}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Capabilities Section */}
      <section id="capabilities">
        <div style={{ marginBottom: "16px" }}>
          <h2 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 6px" }}>
            Portal Capabilities
          </h2>
          <p style={{ margin: 0, fontSize: "14px", color: "var(--text-muted)" }}>
            Available modules after authenticating with your Sentinel organization account.
          </p>
        </div>

        <div className="three-col-grid">
          <div className="card">
            <span className="badge badge-accent" style={{ marginBottom: "10px" }}>
              Dashboard
            </span>
            <h3 style={{ fontSize: "16px", margin: "0 0 8px" }}>Workforce Overview</h3>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.55 }}>
              View live employee headcount metrics, your verified MFA status, and role clearance at a glance.
            </p>
          </div>
          <div className="card">
            <span className="badge badge-accent" style={{ marginBottom: "10px" }}>
              Workforce &amp; Leave
            </span>
            <h3 style={{ fontSize: "16px", margin: "0 0 8px" }}>Governance &amp; Attendance</h3>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.55 }}>
              HR and Admin users moderate promotions and leave requests; employees clock shifts and browse the directory.
            </p>
          </div>
          <div className="card">
            <span className="badge badge-accent" style={{ marginBottom: "10px" }}>
              Profile &amp; Session
            </span>
            <h3 style={{ fontSize: "16px", margin: "0 0 8px" }}>Verified Identity Claims</h3>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.55 }}>
              Inspect your federated employee ID, organization role, MFA verification status, and active session controls.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
