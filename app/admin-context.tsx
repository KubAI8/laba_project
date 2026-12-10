"use client";

import { createContext, useContext, type ReactNode } from "react";

// Czy pokazać linki administratora. Decyduje serwer (app/layout.tsx); to tylko wygląd — dostępu pilnują strona i endpointy.
const AdminContext = createContext(false);

export function AdminProvider({ isAdmin, children }: { isAdmin: boolean; children: ReactNode }) {
  return <AdminContext.Provider value={isAdmin}>{children}</AdminContext.Provider>;
}

export const useIsAdmin = () => useContext(AdminContext);
