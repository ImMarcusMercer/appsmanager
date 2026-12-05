import Link from "next/link";
export default function NotFound() {
  return (
    <section className="page-wrap">
      <h1>Nothing here just yet.</h1>
      <Link className="text-link" href="/apps">
        Back to the apps →
      </Link>
    </section>
  );
}
