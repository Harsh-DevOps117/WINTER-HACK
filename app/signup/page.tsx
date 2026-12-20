export const dynamic = "force-dynamic";
import { authMode } from "@/lib/auth-mode";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
export default function Page() {
  return (
    <main id="main-content" className="login-page">
      <div className="card login-card account-card">
        <Brand />
        <h1>Your way home starts here.</h1>
        <p>
          Create an account, verify your email, and choose the journeys you want
          us to watch.
        </p>
        <LoginForm
          demo={authMode().demo}
          unavailable={!authMode().ready}
          initialStep="signup"
        />
      </div>
    </main>
  );
}
