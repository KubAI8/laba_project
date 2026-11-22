import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../lib/session";
import Login from "../login";
import SiteNav from "../site-nav";
import UploadForm from "./upload-form";

// Wklejanie dokumentów do bazy wiedzy — tylko po zalogowaniu. Zapis idzie przez /api/knowledge/upload.
export default async function UploadPage() {
  const cookieStore = await cookies();
  if (!isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) return <Login />;

  return (
    <main className="app">
      <div className="header">
        <h1 className="title">Baza wiedzy</h1>
        <SiteNav current="upload" />
      </div>

      <div className="panel">
        <UploadForm />
      </div>
    </main>
  );
}
