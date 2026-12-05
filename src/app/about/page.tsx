import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
export const metadata = { title: "About Us", description: "About FIND." };
export default function About() {
  return (
    <section className="page-wrap prose">
      <h1>About Us</h1>
      <p>
        FIND brings our apps together in one place. Explore the collection and
        register for early access.
      </p>
      <Link className="button primary" href="/apps">
        Explore apps
        <ArrowUpRight size={18} />
      </Link>
    </section>
  );
}
