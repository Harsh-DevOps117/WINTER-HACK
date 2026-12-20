import Link from "next/link";
export default function NotFound() {
  return (
    <main className="page-error">
      <h1>This platform doesn’t exist.</h1>
      <p>Let’s get you back to your journey.</p>
      <Link href="/" className="button primary">
        Back to overview
      </Link>
    </main>
  );
}
