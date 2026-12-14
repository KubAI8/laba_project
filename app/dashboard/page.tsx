import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { tomorrowWarsaw } from "../../lib/travel";
import { DailyCostCounter } from "../cost";
import SiteNav from "../site-nav";
import PageLead from "../page-lead";
import TravelAssistant from "../travel-assistant";

// Asystent podróży pod osobnym adresem — tylko po zalogowaniu. Decyzję podejmuje serwer, tak jak na stronie czatu.
// Ten sam asystent jest też zakładką „Podróż” w czacie.
export default async function DashboardPage() {
  if (!(await getUser())) redirect("/login");
  return (
    <main className="app app-wide">
      <div className="header">
        <div>
          <h1 className="title">Asystent podróży</h1>
          <DailyCostCounter />
        </div>
        <SiteNav />
      </div>
      <PageLead>Podaj miasto i datę wyjazdu. Agent zbierze potrzebne informacje, a Ty zdecydujesz, co z nich wykorzystać.</PageLead>
      {/* Domyślna data liczona na serwerze — przeglądarka dostaje gotową wartość, bez rozjazdu przy hydratacji. */}
      <TravelAssistant defaultDate={tomorrowWarsaw()} />
    </main>
  );
}
