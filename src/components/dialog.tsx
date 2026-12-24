"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./icon";
import { useT } from "@/components/shop/i18n";

/** Ochiq turgan paytdagina chiziladi: {open && <Dialog ...>} */
export function Dialog({ title, className, onClose, children }: {
  title: string; className?: string; onClose: () => void; children: ReactNode;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <button type="button" onClick={onClose} aria-label={t("Yopish")}><Icon name="close" /></button>
      </div>
      <div>{children}</div>
    </dialog>
  );
}
