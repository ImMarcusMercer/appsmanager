"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="page-wrap">
      <h1>A small interruption.</h1>
      <p>We couldn’t complete this request. Please try again shortly.</p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
