import { requireAdmin } from "@/lib/auth";
import { SchoolSettings } from "@/models";
import { Navigation } from "@/components/navigation";
import { Banner } from "@/components/common";
import { signOut } from "@/actions/auth";
import { DataRefreshProvider } from "@/components/data-refresh";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireAdmin();
  const school = await SchoolSettings.findOne().lean();
  return (
    <DataRefreshProvider>
      <div className="app-shell">
        <aside className="sidebar no-print">
          <a href="/" className="sidebar-brand">
            <Banner compact />
            <span>Management & Accounts</span>
          </a>
          <p className="side-label">WORKSPACE</p>
          <Navigation />
          <div className="sidebar-footer">
            <span className="avatar">{admin.name.charAt(0)}</span>
            <div>
              <strong>{admin.name}</strong>
              <small>Administrator</small>
            </div>
          </div>
        </aside>
        <div className="workspace min-w-0 flex-1 overflow-x-hidden">
          <header className="topbar no-print">
            <div>
              <strong>{school?.name ?? "Dar-e-Arqam School"}</strong>
              <span>English Medium · Playgroup to Grade 8</span>
            </div>
            <form action={signOut}>
              <button className="sign-out" type="submit">
                Sign out
              </button>
            </form>
          </header>
          <main className="main-content">{children}</main>
        </div>
      </div>
    </DataRefreshProvider>
  );
}
