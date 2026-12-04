import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { DailyCostCounter } from "../cost";
import SiteNav from "../site-nav";
import TriageForm from "./triage-form";

// Misja „Triage maili” — tylko po zalogowaniu. Sortowanie idzie przez /api/email-triage.
export default async function EmailTriagePage() {
  if (!(await getUser())) redirect("/login");
  return (
    <main className="app">
      <div className="header">
        <div>
          <h1 className="title">Triage maili</h1>
          <DailyCostCounter />
        </div>
        <SiteNav current="triage" />
      </div>
      <TriageForm />
    </main>
  );
}
