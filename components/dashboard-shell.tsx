import { AuthSessionRedirect } from "@/components/auth-session-redirect";
import { SidebarNav } from "@/components/sidebar-nav";

type DashboardShellProps = {
  children: React.ReactNode;
};

export function DashboardShell({ children }: DashboardShellProps) {
  return (
    <div className="flex min-h-screen bg-slate-100">
      <SidebarNav />

      <main className="flex-1 p-6 lg:p-8">
        <div className="mx-auto w-full max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
