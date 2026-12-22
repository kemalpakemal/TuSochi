"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, Heart, MapPin, User as UserIcon } from "lucide-react";

const TABS = [
  { href: "/#map", label: "Карта", match: "map", Icon: MapPin },
  { href: "/", label: "Афиша", match: "home", Icon: Calendar },
  { href: "/profile#saved", label: "Избранное", match: "saved", Icon: Heart },
  { href: "/profile", label: "Профиль", match: "profile", Icon: UserIcon },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();
  const [hash, setHash] = useState("");

  useEffect(() => {
    const syncHash = () => setHash(window.location.hash || "");
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [pathname]);

  function handleTabClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ) {
    if (href === "/#map" && pathname === "/") {
      e.preventDefault();
      window.history.replaceState(null, "", "/#map");
      setHash("#map");
      document.getElementById("map")?.scrollIntoView({ behavior: "smooth" });
    } else if (href === "/" && pathname === "/") {
      e.preventDefault();
      if (window.location.hash) window.history.replaceState(null, "", "/");
      setHash("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (href === "/profile#saved" && pathname.startsWith("/profile")) {
      e.preventDefault();
      window.history.replaceState(null, "", "/profile#saved");
      setHash("#saved");
      document.getElementById("saved")?.scrollIntoView({ behavior: "smooth" });
    } else if (href === "/profile" && pathname.startsWith("/profile")) {
      e.preventDefault();
      if (window.location.hash) {
        window.history.replaceState(null, "", "/profile");
      }
      setHash("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <nav className="mobile-bottom-nav" aria-label="Мобильная навигация">
      {TABS.map(({ href, label, match, Icon }) => {
        const active =
          (match === "map" && pathname === "/" && hash === "#map") ||
          (match === "home" && pathname === "/" && hash !== "#map") ||
          (match === "saved" &&
            pathname.startsWith("/profile") &&
            hash === "#saved") ||
          (match === "profile" &&
            pathname.startsWith("/profile") &&
            hash !== "#saved");
        return (
          <Link
            key={label}
            href={href}
            onClick={(e) => handleTabClick(e, href)}
            className={active ? "mobile-tab active" : "mobile-tab"}
          >
            <Icon size={20} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
