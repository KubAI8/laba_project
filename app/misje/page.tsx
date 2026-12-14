import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { MISSIONS, publicMission } from "../../lib/missions";
import { DailyCostCounter } from "../cost";
import SiteNav from "../site-nav";
import PageLead from "../page-lead";
import MissionRunner from "./mission-runner";

// Misje: zadania, które agent wykonuje od danych wejściowych do gotowego wyniku — tylko po zalogowaniu.
export default async function MissionsPage() {
  if (!(await getUser())) redirect("/login");
  return (
    <main className="app">
      <div className="header">
        <div>
          <h1 className="title">Misje</h1>
          <DailyCostCounter />
        </div>
        <SiteNav current="misje" />
      </div>
      <PageLead>Wybierz zadanie, wypełnij dane i uruchom je. Agent wykona je od początku do końca i pokaże raport ze źródłami.</PageLead>
      <MissionRunner missions={MISSIONS.map(publicMission)} />
    </main>
  );
}
