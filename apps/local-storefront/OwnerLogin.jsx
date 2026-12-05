import React, { useEffect, useState } from "react";
import { initializeApp } from "@firebase/app";
import {
  initializeAuth,
  connectAuthEmulator,
  GoogleAuthProvider,
  signInWithPopup,
  browserPopupRedirectResolver,
  inMemoryPersistence,
  signOut,
} from "@firebase/auth";
import { Button } from "../../packages/ui/src/components/ui/button.jsx";

const app = initializeApp({
  apiKey: "demo-wakilku",
  projectId: "demo-wakilku",
  authDomain: "demo-wakilku.firebaseapp.com",
});
const auth = initializeAuth(app, { persistence: inMemoryPersistence });
connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
export default function OwnerLogin({ locale, t, busy, run, api, load }) {
  const [code, setCode] = useState(""),
    [rehearsal, setRehearsal] = useState(null);
  useEffect(() => {
    api("auth-options")
      .then((data) => setRehearsal(data.rehearsal))
      .catch(() => setRehearsal(false));
  }, [api]);
  const [popupIssue, setPopupIssue] = useState(false);
  async function googleLogin() {
    setPopupIssue(false);
    auth.languageCode = locale;
    try {
      const { user } = await signInWithPopup(
        auth,
        new GoogleAuthProvider(),
        browserPopupRedirectResolver
      );
      await api("google-login", "POST", { idToken: await user.getIdToken() });
    } catch (error) {
      if (["auth/popup-blocked", "auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/operation-not-supported-in-this-environment"].includes(error.code)) {
        setPopupIssue(true);
        return;
      }
      throw error;
    } finally {
      await signOut(auth);
    }
    await load();
  }
  return (
    <section className="entry-panel login-panel">
      {rehearsal && (
        <details open>
          <summary>{t("rehearsal")}</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api("login", "POST", { code });
                setCode("");
                await load();
              });
            }}
          >
            <label>
              {t("code")}
              <input
                type="password"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <Button disabled={busy}>{t("login")}</Button>
          </form>
        </details>
      )}
      {rehearsal !== null && (
        <>
          <Button className={rehearsal ? "secondary" : undefined} disabled={busy} onClick={() => run(googleLogin)}>
            {t("googleLogin")}
          </Button>
          {popupIssue && <p role="alert">{t("popupHelp")}</p>}
          <p className="auth-hint">{t("accountHelp")}</p>
        </>
      )}
    </section>
  );
}
