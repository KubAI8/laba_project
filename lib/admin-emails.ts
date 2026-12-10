// Kto jest administratorem: adresy ze zmiennej ADMIN_EMAILS (po przecinku). Pusta zmienna = nikt. Tylko serwer.
export function isAdminEmail(email: string | null | undefined, list: string | undefined = process.env.ADMIN_EMAILS): boolean {
  const wanted = email?.trim().toLowerCase();
  if (!wanted) return false;
  return (list ?? "").split(",").some((entry) => entry.trim().toLowerCase() === wanted);
}
