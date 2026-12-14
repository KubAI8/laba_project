import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAdminUser } from "../../lib/admin-guard";
import { recordEvent } from "../../lib/auth/security-log";
import { getUser, type AuthUser } from "../../lib/auth/user";
import { DailyCostCounter } from "../cost";
import SiteNav from "../site-nav";
import PageLead from "../page-lead";
import AdminNav, { type AdminPage } from "./admin-nav";
import "./admin.css";

// Wspólna rama stron panelu: nagłówek z nawigacją aplikacji („Panel” podświetlony) i menu panelu.
export function AdminShell({ current, title, lead, children }: { current: AdminPage; title: string; lead?: string; children: ReactNode }) {
  return (
    <main className="app admin">
      <div className="header">
        <div>
          <h1 className="title">{title}</h1>
          <DailyCostCounter />
        </div>
        <SiteNav current="panel" />
      </div>
      <AdminNav current={current} />
      {lead && <PageLead>{lead}</PageLead>}
      {children}
    </main>
  );
}

// Bramka każdej strony panelu: bez logowania przenosi na /login, bez uprawnień pokazuje „Brak dostępu” i nic nie czyta.
// Wołana PRZED jakimkolwiek odczytem danych. Zwraca administratora albo gotową stronę odmowy.
export async function guardAdminPage(
  current: AdminPage,
  title: string,
  path: string,
): Promise<{ admin: AuthUser; denied?: undefined } | { admin?: undefined; denied: ReactNode }> {
  if (!(await getUser())) redirect("/login");
  const admin = await getAdminUser();
  if (admin) return { admin };
  await recordEvent("brak dostępu", `wejście na stronę ${path}`);
  return {
    denied: (
      <AdminShell current={current} title={title}>
        <div className="panel">
          <p className="error">Brak dostępu. Tę stronę widzi tylko administrator.</p>
        </div>
      </AdminShell>
    ),
  };
}
