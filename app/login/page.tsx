import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { Banner } from "@/components/common";
import { ActionForm } from "@/components/forms";
import { Field } from "@/components/fields";
import { signIn } from "@/actions/auth";
export const dynamic = "force-dynamic";
export default async function Login() {
  if (await currentAdmin()) redirect("/");
  return (
    <main className="login-page">
      <section className="login-story">
        <Banner />
        <div>
          <p className="eyebrow text-emerald-200">DAR-E-ARQAM SCHOOL</p>
          <h1>A clear view of every school day.</h1>
          <p>
            Students, fees, staff and accounts — together in one secure
            workspace.
          </p>
          <span>English Medium · Playgroup / Nursery to Grade 8</span>
        </div>
      </section>
      <section className="login-card">
        <p className="eyebrow">ADMIN WORKSPACE</p>
        <h2>Welcome back</h2>
        <p className="muted mb-8">Sign in to manage your school.</p>
        <ActionForm action={signIn} label="Sign in" className="space-y-5">
          <Field
            label="Email address"
            name="email"
            type="email"
            autoComplete="username"
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
          />
        </ActionForm>
        <p className="mt-8 text-sm text-slate-500">
          Authorized school administrators only.
        </p>
      </section>
    </main>
  );
}
