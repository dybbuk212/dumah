"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);

    if (response?.ok) {
      const next = new URLSearchParams(window.location.search).get("next");
      const target = new URL(next ?? "/", window.location.origin);
      window.location.assign(target.origin === window.location.origin ? target.href : "/");
      return;
    }
    const payload = (await response?.json().catch(() => null)) as { error?: string } | null;
    setError(payload?.error ?? "Unable to sign in.");
    setBusy(false);
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
      <form onSubmit={submit} className="panel panel-pad" style={{ width: "100%", maxWidth: 340, display: "flex", flexDirection: "column", gap: 14 }}>
        <span className="brand-lockup">
          <Image src="/dumah-mark-light.svg" alt="" width={30} height={30} priority />
          <span className="brand-word">dumah<b>.</b></span>
        </span>
        <h1 style={{ fontSize: 16, fontWeight: 650 }}>Sign in</h1>
        <label className="field">
          Admin password
          <input className="input" type="password" autoFocus required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        {error && <p role="alert" style={{ color: "#ff8f8f", fontSize: 12 }}>{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
