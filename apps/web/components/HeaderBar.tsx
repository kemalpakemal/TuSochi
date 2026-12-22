"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Sun, User as UserIcon } from "lucide-react";
import { useAppAuth } from "./AuthProvider.tsx";
import { PWAInstallButton } from "./PWAInstall.tsx";

const NAV_LINKS = [
  { href: "/", label: "Афиша", match: "home" },
  { href: "/#map", label: "Карта", match: "map" },
  { href: "/profile", label: "Мои планы", match: "profile" },
  { href: "/partner", label: "Для заведений", match: "partner" },
  { href: "/admin", label: "Админ", match: "admin" },
] as const;

export function HeaderBar() {
  const pathname = usePathname();
  const [hash, setHash] = useState("");
  const { user, ready, signingIn, openSignInModal, theme, toggleTheme } =
    useAppAuth();

  useEffect(() => {
    const syncHash = () => setHash(window.location.hash || "");
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [pathname]);

  function handleNavClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ) {
    if (pathname !== "/") return;
    if (href === "/#map") {
      e.preventDefault();
      window.history.replaceState(null, "", "/#map");
      setHash("#map");
      document.getElementById("map")?.scrollIntoView({ behavior: "smooth" });
    } else if (href === "/") {
      e.preventDefault();
      if (window.location.hash) {
        window.history.replaceState(null, "", "/");
      }
      setHash("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link
          className="brand"
          href="/"
          onClick={(e) => handleNavClick(e, "/")}
        >
          Tu<span>Sochi</span>
        </Link>

        <nav className="topnav" aria-label="Основная навигация">
          {NAV_LINKS.map((item) => {
            const active =
              item.match === "map"
                ? pathname === "/" && hash === "#map"
                : item.match === "home"
                  ? pathname === "/" && hash !== "#map"
                  : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                className={active ? "nav-link active" : "nav-link"}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="topbar-actions">
          <PWAInstallButton compact />
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={
              theme === "dark"
                ? "Включить светлую тему"
                : "Включить тёмную тему"
            }
            title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {!ready ? (
            <span className="nav-action-placeholder" />
          ) : user ? (
            <Link href="/profile" className="button button-compact">
              <UserIcon size={16} />
              <span>Кабинет</span>
            </Link>
          ) : (
            <button
              type="button"
              className="button button-compact"
              disabled={signingIn}
              onClick={openSignInModal}
            >
              {signingIn ? "Вход…" : "Войти"}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
