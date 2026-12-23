import type { ReactNode } from "react";

/** Ma'lumot sahifalari uchun sarlavha va ustun */
export const InfoPage = ({ title, narrow, children }: { title: ReactNode; narrow?: boolean; children: ReactNode }) => (
  <div className={`wrap section info${narrow ? " narrow" : ""}`}><h1 className="listing-title">{title}</h1>{children}</div>
);
