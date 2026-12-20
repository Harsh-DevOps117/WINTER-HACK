import { logout } from "@/app/account/actions";
export default function Page() {
  return (
    <main id="main-content" className="page-error">
      <h1>Your workspace is paused.</h1>
      <p>
        An operator has suspended this account. Alerts are disabled while your
        workspace is paused.
      </p>
      <form action={logout}>
        <button className="button primary">Sign out</button>
      </form>
    </main>
  );
}
