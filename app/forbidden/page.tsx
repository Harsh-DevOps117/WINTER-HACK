import Link from "next/link";
export default function Page() {
  return (
    <main id="main-content" className="page-error">
      <h1>This space is for operators.</h1>
      <p>
        Your account does not have administrator access. Your personal journeys
        are still available.
      </p>
      <Link href="/" className="button primary">
        Back to my journeys
      </Link>
    </main>
  );
}
