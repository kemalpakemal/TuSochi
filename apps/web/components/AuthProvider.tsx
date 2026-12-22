"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { X } from "lucide-react";
import {
  auth,
  logOut,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from "../lib/firebase.ts";

type AuthContextValue = {
  user: User | null;
  ready: boolean;
  signingIn: boolean;
  error: string;
  signIn: () => Promise<void>;
  openSignInModal: () => void;
  closeSignInModal: () => void;
  signOut: () => Promise<void>;
  theme: "dark" | "light";
  toggleTheme: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function localizeAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err && "code" in err
      ? String((err as { code?: unknown }).code || "")
      : "";
  if (code.includes("popup-blocked") || code.includes("popup-closed")) {
    return "Окно входа Google было заблокировано или закрыто. Войдите по email и паролю ниже.";
  }
  if (code.includes("invalid-credential") || code.includes("wrong-password")) {
    return "Неверный email или пароль.";
  }
  if (code.includes("email-already-in-use")) {
    return "Этот email уже зарегистрирован. Переключитесь на вход по паролю.";
  }
  if (code.includes("weak-password")) {
    return "Пароль должен содержать минимум 6 символов.";
  }
  if (code.includes("invalid-email")) {
    return "Проверьте корректность email-адреса.";
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Не удалось выполнить вход. Попробуйте ещё раз.";
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [registerMode, setRegisterMode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setReady(true);
      if (u) {
        setModalOpen(false);
        setError("");
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const openSignInModal = useCallback(() => {
    setError("");
    setModalOpen(true);
  }, []);

  const closeSignInModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const signInWithGoogleHandler = useCallback(async () => {
    setSigningIn(true);
    setError("");
    try {
      await signInWithGoogle();
      setModalOpen(false);
    } catch (e) {
      setError(localizeAuthError(e));
      setModalOpen(true);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const submitEmailAuth = useCallback(async () => {
    setSigningIn(true);
    setError("");
    try {
      if (registerMode) {
        await registerWithEmail(email, password);
      } else {
        await signInWithEmail(email, password);
      }
      setPassword("");
      setModalOpen(false);
    } catch (e) {
      setError(localizeAuthError(e));
    } finally {
      setSigningIn(false);
    }
  }, [email, password, registerMode]);

  const signIn = useCallback(async () => {
    openSignInModal();
  }, [openSignInModal]);

  const signOut = useCallback(async () => {
    await logOut();
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        ready,
        signingIn,
        error,
        signIn,
        openSignInModal,
        closeSignInModal,
        signOut,
        theme,
        toggleTheme,
      }}
    >
      {children}

      {modalOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSignInModal();
          }}
        >
          <div
            className="card stack modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
          >
            <div className="row spread">
              <h2 id="auth-modal-title" style={{ margin: 0, fontSize: "1.25rem" }}>
                Вход в TuSochi
              </h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Закрыть"
                onClick={closeSignInModal}
              >
                <X size={18} />
              </button>
            </div>

            <p className="muted" style={{ margin: 0 }}>
              Войдите через Google или по email, чтобы сохранять избранное,
              получать QR-проходки «Я иду» и бронировать столики.
            </p>

            <button
              type="button"
              className="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogleHandler()}
            >
              {signingIn ? "Входим…" : "Войти через Google"}
            </button>

            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void submitEmailAuth();
              }}
            >
              <label>
                Email
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                Пароль
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={registerMode ? "new-password" : "current-password"}
                  placeholder="Минимум 6 символов"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>

              {error && (
                <p role="alert" className="error" style={{ margin: 0 }}>
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="button secondary"
                disabled={signingIn}
              >
                {registerMode ? "Создать аккаунт по email" : "Войти по email"}
              </button>
              <button
                type="button"
                className="button secondary button-compact"
                onClick={() => {
                  setRegisterMode((prev) => !prev);
                  setError("");
                }}
              >
                {registerMode
                  ? "Уже есть аккаунт? Войти"
                  : "Нет аккаунта? Зарегистрироваться"}
              </button>
            </form>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAppAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAppAuth must be used inside AppProviders");
  return ctx;
}
