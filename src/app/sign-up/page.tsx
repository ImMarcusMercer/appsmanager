import Link from "next/link";
import { SignupForm } from "@/components/forms";
export const metadata = { title: "Sign up" };
export default function SignUp() {
  return (
    <section className="page-wrap login-box">
      <h1>Create an account</h1>
      <p>Browsing and app registration don’t require an account.</p>
      <SignupForm />
      <p className="auth-switch">
        Already registered? <Link href="/sign-in">Sign in</Link>
      </p>
    </section>
  );
}
