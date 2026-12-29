"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { applyThemeChoice, getThemeChoice, subscribeToThemeChoice, type ThemeChoice } from "@/components/theme-preference";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function SettingsPanel({ initialName, initialEmail, supportEmail }: { initialName: string; initialEmail: string; supportEmail: string }) {
  const theme = useSyncExternalStore(subscribeToThemeChoice, getThemeChoice, () => "light" as ThemeChoice);
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [profileBusy, setProfileBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  function changeTheme(choice: ThemeChoice) {
    applyThemeChoice(choice);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileBusy(true);
    setProfileMessage("");
    setProfileError("");
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setProfileError("Supabase is not configured.");
      setProfileBusy(false);
      return;
    }
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const update = await supabase.auth.updateUser({
      data: { full_name: cleanName },
      ...(cleanEmail !== initialEmail.toLowerCase() ? { email: cleanEmail } : {}),
    });
    setProfileBusy(false);
    if (update.error) {
      setProfileError(update.error.message);
      return;
    }
    setName(cleanName);
    setProfileMessage(cleanEmail !== initialEmail.toLowerCase()
      ? "Name saved. Check your new email inbox to confirm the address change."
      : "Profile saved.");
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");
    if (password.length < 8) {
      setPasswordError("Use at least 8 characters for your new password.");
      return;
    }
    if (password !== passwordConfirm) {
      setPasswordError("The passwords do not match.");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setPasswordError("Supabase is not configured.");
      return;
    }
    setPasswordBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setPasswordBusy(false);
    if (error) {
      setPasswordError(error.message);
      return;
    }
    setPassword("");
    setPasswordConfirm("");
    setPasswordMessage("Password updated.");
  }

  return <div className="settings-layout">
    <section className="settings-card" aria-labelledby="theme-title">
      <div><span className="card-kicker">APPEARANCE</span><h2 id="theme-title">Theme</h2><p>Choose how Focus Flow looks on this device.</p></div>
      <label className="settings-field" htmlFor="theme-choice">Color theme</label>
      <select id="theme-choice" onChange={(event) => changeTheme(event.target.value as ThemeChoice)} value={theme}>
        <option value="light">Light</option><option value="dark">Dark</option><option value="system">Use device setting</option>
      </select>
    </section>

    <section className="settings-card" aria-labelledby="profile-title">
      <div><span className="card-kicker">ACCOUNT</span><h2 id="profile-title">Profile</h2><p>Update the name and email linked to your account.</p></div>
      <form className="settings-form" onSubmit={(event) => void saveProfile(event)}>
        <label htmlFor="profile-name">Name</label><input autoComplete="name" id="profile-name" maxLength={100} onChange={(event) => setName(event.target.value)} required value={name} />
        <label htmlFor="profile-email">Email address</label><input autoComplete="email" id="profile-email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
        {profileError && <p className="form-message form-error" role="alert">{profileError}</p>}{profileMessage && <p className="form-message form-success" role="status">{profileMessage}</p>}
        <button className="auth-submit" disabled={profileBusy} type="submit">{profileBusy ? "Saving…" : "Save profile"}</button>
      </form>
    </section>

    <section className="settings-card" aria-labelledby="security-title">
      <div><span className="card-kicker">SECURITY</span><h2 id="security-title">Change password</h2><p>Choose a new password with at least eight characters.</p></div>
      <form className="settings-form" onSubmit={(event) => void savePassword(event)}>
        <label htmlFor="new-password">New password</label><input autoComplete="new-password" id="new-password" minLength={8} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
        <label htmlFor="confirm-password">Confirm new password</label><input autoComplete="new-password" id="confirm-password" onChange={(event) => setPasswordConfirm(event.target.value)} required type="password" value={passwordConfirm} />
        {passwordError && <p className="form-message form-error" role="alert">{passwordError}</p>}{passwordMessage && <p className="form-message form-success" role="status">{passwordMessage}</p>}
        <button className="auth-submit" disabled={passwordBusy} type="submit">{passwordBusy ? "Updating…" : "Update password"}</button>
      </form>
    </section>

    <section className="settings-card settings-contact" aria-labelledby="contact-title">
      <div><span className="card-kicker">NEED A HAND?</span><h2 id="contact-title">Contact us</h2><p>Send feedback or ask for help with your account.</p></div>
      {supportEmail ? <a className="secondary-action" href={`mailto:${supportEmail}?subject=Focus%20Flow%20support`}>Email support</a> : <p className="editor-footnote">Support email hasn’t been configured yet. Set <code>NEXT_PUBLIC_SUPPORT_EMAIL</code> to add a contact address here.</p>}
    </section>

    <section className="settings-card settings-logout" aria-labelledby="logout-title">
      <div><span className="card-kicker">FINISHED FOR NOW?</span><h2 id="logout-title">Log out</h2><p>Log out of Focus Flow on this device.</p></div>
      <SignOutButton />
    </section>
  </div>;
}
