"use client";

import { createContext, use, type ReactNode } from "react";
import { Icon } from "../icon";

const Day = createContext<string | null>(null);

/** Xaridor hududiga eng yaqin yetkazish kuni: hamma kartochkada bitta */
export const DeliveryDay = ({ value, children }: { value: string | null; children: ReactNode }) => <Day value={value}>{children}</Day>;
export function CardDelivery() {
  const day = use(Day);
  return day && <p className="card-delivery"><Icon name="truck" />{day}</p>;
}
