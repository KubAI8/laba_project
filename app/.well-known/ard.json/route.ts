import { ardManifest, siteOrigin } from "../../../lib/discovery";

// /.well-known/ard.json: manifest ARD (Agentic Resource Discovery): lista wpisów opisujących agenta dla rejestrów i innych agentów.
export function GET() {
  return Response.json(ardManifest(siteOrigin(process.env.NEXT_PUBLIC_SITE_URL)));
}
