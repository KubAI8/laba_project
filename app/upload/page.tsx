import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../lib/session";
import { getSupabase } from "../../lib/supabase";
import { formatAddedAt, listDocuments } from "../../lib/knowledge";
import Login from "../login";
import SiteNav from "../site-nav";
import UploadForm, { type ListedDocument } from "./upload-form";

// Wklejanie dokumentów do bazy wiedzy — tylko po zalogowaniu (lista dokumentów też). Zapis i usuwanie idą przez /api/knowledge.
export default async function UploadPage() {
  const cookieStore = await cookies();
  if (!isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) return <Login />;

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
        <h1 className="title">Baza wiedzy</h1>
        <SiteNav current="upload" />
      </div>

      <UploadForm documents={documents} listFailed={failed} />
    </main>
  );
}
