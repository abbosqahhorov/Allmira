"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Message = { text: string; link?: { href: string; label: string }; undo?: () => void };
let show: (message: Message) => void = () => {};
export const toast = (message: Message) => show(message);

export function Toaster() {
  const [message, setMessage] = useState<Message | null>(null);
  useEffect(() => {
    show = setMessage;
    return () => { show = () => {}; };
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), message.link || message.undo ? 6000 : 2600);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div role="status">
      {message && (
        <div className="toast">
          <span>{message.text}</span>
          {message.link && <Link href={message.link.href} onClick={() => setMessage(null)}>{message.link.label}</Link>}
          {message.undo && <button type="button" onClick={() => { message.undo!(); setMessage(null); }}>Qaytarish</button>}
        </div>
      )}
    </div>
  );
}
