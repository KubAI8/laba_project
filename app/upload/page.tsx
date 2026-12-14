import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { recordEvent } from "../../lib/auth/security-log";
import { isAdminEmail } from "../../lib/admin-emails";
import { NO_ADMIN_MESSAGE } from "../../lib/auth/admin";
import { getSupabase } from "../../lib/supabase";
import { formatAddedAt, listDocuments } from "../../lib/knowledge";
import { DailyCostCounter } from "../cost";
import SiteNav from "../site-nav";
import PageLead from "../page-lead";
import UploadForm, { type ListedDocument } from "./upload-form";

// Wklejanie dokumentów do bazy wiedzy — tylko po zalogowaniu (lista dokumentów też). Zapis i usuwanie idą przez /api/knowledge.
export default async function UploadPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  // Dokumenty dodaje tylko administrator. Pozostali nie dostają nawet listy.
  if (!isAdminEmail(user.email)) {
    await recordEvent("brak dostępu", "wejście na stronę /upload");
    return (
      <main className="app">
        <div className="header">
          <div>
            <h1 className="title">Baza wiedzy</h1>
            <DailyCostCounter />
          </div>
          <SiteNav current="upload" />
        </div>
        <div className="panel">
          <p className="error">{NO_ADMIN_MESSAGE}</p>
        </div>
      </main>
    );
  }

  let documents: ListedDocument[] = [];
  let failed = false;
  const db = getSupabase();
  if (db) {
    const listed = await listDocuments(db);
    if (listed.ok === true) {
      documents = listed.documents.map((doc) => ({ id: doc.id, title: doc.title, addedAt: formatAddedAt(doc.createdAt), chunks: doc.chunks }));
    } else {
      console.warn("Nie udało się wczytać listy dokumentów:", listed.message); // strona pokazuje własny komunikat
      failed = true;
    }
  } else {
    failed = true;
  }

  return (
    <main className="app">
      <div className="header">
        <div>
          <h1 className="title">Baza wiedzy</h1>
          <DailyCostCounter />
        </div>
        <SiteNav current="upload" />
      </div>
      <PageLead>Dodaj cennik, regulamin lub opis promocji. Agent odpowiada klientom wyłącznie na podstawie tych dokumentów.</PageLead>

      <UploadForm documents={documents} listFailed={failed} />
    </main>
  );
}
