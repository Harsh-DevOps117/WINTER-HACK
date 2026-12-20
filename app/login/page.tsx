export const dynamic = "force-dynamic";
import { authMode } from "@/lib/auth-mode";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import Link from "next/link";
export default function Page() {
  return (
    <main id="main-content" className="login-page">
      <div className="card login-card account-card">
        <Link
          href={authMode().demo ? "/welcome" : "/"}
          className="auth-home-link"
          aria-label="Fog Mode home"
        >
          <Brand />
        </Link>
        <span className="eyebrow auth-eyebrow">
          YOUR JOURNEY. YOUR OWN SPACE.
        </span>
        <h1>A calmer way home.</h1>
        <p>
          Sign in to save your connections and receive only the alerts that
          belong to you.
        </p>
        <LoginForm demo={authMode().demo} unavailable={!authMode().ready} />
      </div>
    </main>
  );
}
