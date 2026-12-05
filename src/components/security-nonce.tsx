"use client";
import { createContext, useContext } from "react";
const NonceContext = createContext<string | undefined>(undefined);
export function SecurityNonce({
  nonce,
  children,
}: {
  nonce: string;
  children: React.ReactNode;
}) {
  return (
    <NonceContext.Provider value={nonce}>{children}</NonceContext.Provider>
  );
}
export const useSecurityNonce = () => useContext(NonceContext);
