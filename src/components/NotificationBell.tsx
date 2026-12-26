"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Notification {
  id: number;
  kind: string;
  text: string;
  read: number;
  createdAt: number;
}

function fmtDate(ms: number): string {
  if (!ms) return "";
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

/** Bell icon with an unread counter and a dropdown list of notifications. */
export default function NotificationBell() {
  const [items, setItems] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const wrapRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { notifications?: Notification[] };
      setItems(data.notifications ?? []);
    } catch {
      /* keep the last list */
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const unread = items.filter((n) => !n.read).length;

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      if (unread > 0) {
        setFresh(new Set(items.filter((n) => !n.read).map((n) => n.id)));
        setItems((prev) => prev.map((n) => ({ ...n, read: 1 })));
        try {
          await fetch("/api/notifications", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "read" }),
          });
        } catch {
          /* the badge comes back on the next load if the server did not get it */
        }
      }
      await load();
    } else {
      setFresh(new Set());
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        className="relative grid h-8 w-8 place-items-center rounded-md border border-edge text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
      >
        <span aria-hidden>🔔</span>
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 min-w-[16px] rounded-full bg-rose-500 px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-edge bg-ink-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-edge px-3 py-2 text-xs font-semibold text-slate-200">
            <span>Notifications</span>
            <span className="text-[11px] font-normal text-slate-500">
              Updates every 20 seconds
            </span>
          </div>
          {items.length === 0 ? (
            <p className="px-3 py-4 text-xs text-slate-500">No notifications yet.</p>
          ) : (
            <ul className="thin-scroll max-h-80 divide-y divide-edge/60 overflow-y-auto">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={`px-3 py-2 text-xs leading-relaxed ${
                    fresh.has(n.id) ? "bg-mint-400/10 text-slate-100" : "text-slate-400"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {fresh.has(n.id) && (
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mint-400" aria-hidden />
                    )}
                    <div className="min-w-0">
                      <p>{n.text}</p>
                      <p className="mt-0.5 text-[10px] text-slate-600">{fmtDate(n.createdAt)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
