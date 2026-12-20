"use client";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="page-error">
      <h1>A little fog on our side.</h1>
      <p>
        We couldn’t load your workspace. Your last known journey information is
        kept in storage.
      </p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
