import { llmsTxt, siteOrigin } from "../../lib/discovery";

// /llms.txt: opis agenta w Markdownie dla modeli językowych (llmstxt.org): nagłówek H1, krótki opis i linki do stron publicznych.
export function GET() {
  return new Response(llmsTxt(siteOrigin(process.env.NEXT_PUBLIC_SITE_URL)), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
