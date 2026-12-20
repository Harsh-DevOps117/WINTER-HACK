export const dynamic = "force-dynamic";
import { authMode } from "@/lib/auth-mode";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
export default function Page() {
  return (
    <main id="main-content" className="login-page">
      <div className="card login-card account-card">
        <Brand />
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
