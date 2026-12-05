import Link from "next/link";
import { LoginForm } from "@/components/forms";
export const metadata = { title: "Sign in" };
export default function SignIn() {
  return (
    <section className="page-wrap login-box">
      <h1>Sign in</h1>
      <LoginForm />
      <p className="auth-switch">
        New to FIND? <Link href="/sign-up">Create an account</Link>
      </p>
      <Link className="text-link" href="/">
        Continue browsing →
      </Link>
    </section>
  );
}
