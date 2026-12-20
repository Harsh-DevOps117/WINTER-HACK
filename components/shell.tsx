"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Route,
  Bell,
  SlidersHorizontal,
  ArrowUpRight,
  HelpCircle,
  ChevronDown,
  TrainFront,
  Menu,
  X,
  CloudFog,
  ShieldCheck,
  Search,
  LogIn,
  LogOut,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Brand } from "./brand";
import type { Traveller } from "@/lib/types";
import { logout } from "@/app/account/actions";
import { AssistantLauncher } from "./assistant";
const links = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/journeys", label: "My journeys", icon: Route },
  { href: "/search", label: "Find a connection", icon: Search },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/settings", label: "Preferences", icon: SlidersHorizontal },
];
export function Shell({
  children,
  demo = true,
  user = null,
  ai = false,
}: {
  children: React.ReactNode;
  demo?: boolean;
  user?: Traveller | null;
  ai?: boolean;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 700px)");
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  if (path === "/login") return children;
  return (
    <div className="app-shell">
      <aside
        id="workspace-navigation"
        className={`sidebar ${open ? "open" : ""}`}
        inert={mobile && !open}
        aria-hidden={(mobile && !open) || undefined}
      >
        <Link href="/" className="brand-link" aria-label="Fog Mode home">
          <Brand />
        </Link>
        <button
          className="mobile-close icon-button"
          onClick={() => setOpen(false)}
          aria-label="Close menu"
        >
          <X size={20} />
        </button>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <nav aria-label="Main navigation">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              aria-current={path === href ? "page" : undefined}
              className={`nav-link ${path === href ? "active" : ""}`}
            >
              <Icon size={18} strokeWidth={1.7} />
              {label}
              {label === "Alerts" && <span className="nav-dot" />}
            </Link>
          ))}
          {user?.role === "admin" && (
            <Link
              href="/admin"
              onClick={() => setOpen(false)}
              className={`nav-link admin-nav ${path === "/admin" ? "active" : ""}`}
            >
              <ShieldCheck size={18} /> Admin dashboard
            </Link>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="little-fog">
              <CloudFog size={25} />
            </span>
            <strong>A calmer way home.</strong>
            <p>
              We watch the connection.
              <br />
              You enjoy the journey.
            </p>
            <Link href="/how-it-works">
              How it works <ArrowUpRight size={14} />
            </Link>
          </div>
          <Link href="/how-it-works" className="help-link">
            <HelpCircle size={17} /> Help & information{" "}
            <ArrowUpRight size={14} />
          </Link>
          <div className="profile">
            <span className="avatar">{user?.name[0].toUpperCase() || "Y"}</span>
            <div>
              <strong>{user?.name || "Your workspace"}</strong>
              <small>{user?.email || "Demo explorer"}</small>
            </div>
            {user ? (
              <form action={logout}>
                <button
                  className="icon-button"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={15} />
                </button>
              </form>
            ) : (
              <Link href="/login" aria-label="Sign in">
                <LogIn size={17} />
              </Link>
            )}
          </div>
        </div>
      </aside>
      {open && (
        <button
          className="mobile-overlay"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="main-wrap">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-button"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              aria-expanded={open}
              aria-controls="workspace-navigation"
            >
              <Menu size={21} />
            </button>
            <TrainFront size={17} />
            <span>Workspace</span>
            <span className="slash">/</span>
            <strong>
              {links.find((l) => l.href === path)?.label ||
                (path === "/admin" ? "Operations" : "How it works")}
            </strong>
          </div>
          <div className="topbar-right">
            <AssistantLauncher voice={ai} />
            <span className={`mode-badge ${demo ? "" : "live"}`}>
              <span />
              {demo ? "Demo workspace" : "Live workspace"}
            </span>
            <Link
              href="/alerts"
              className="notification-button"
              aria-label="View alerts"
            >
              <Bell size={19} />
              <span />
            </Link>
            {user ? (
              <span className="top-avatar">{user.name[0].toUpperCase()}</span>
            ) : (
              <Link href="/login" className="top-signin">
                Sign in <ArrowRightIcon />
              </Link>
            )}
          </div>
        </header>
        <main id="main-content">{children}</main>
        <footer className="footer">
          <span>
            <span className="footer-dot" /> A little less uncertainty. A better
            way home.
          </span>
          <span>
            Built for the connections that matter <CloudFog size={15} />
          </span>
        </footer>
      </div>
    </div>
  );
}

function ArrowRightIcon() {
  return <ArrowUpRight size={13} />;
}
