"use client";

import { useRouter } from "next/navigation";
import { ScanButton } from "../scanner";

/** Yorliq skanerlansa, shu tovarning qoldig'i ochiladi */
export function StockScan() {
  const router = useRouter();
  return <ScanButton once onCode={(code) => router.push(`/boshqaruv/qoldiq?q=${encodeURIComponent(code)}`)} />;
}
