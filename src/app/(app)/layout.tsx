import { requireSession } from "@/lib/auth/session";
import { TopNav } from "@/components/nav/TopNav";
import { ThemeSync } from "@/components/ThemeSync";
import { parseTheme } from "@/lib/theme";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-bg)", color: "var(--color-text)" }}>
      <ThemeSync theme={parseTheme(session.user.theme)} />
      <TopNav userName={session.user.name} />
      {children}
    </div>
  );
}
