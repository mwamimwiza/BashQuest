"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";

interface Props {
  role?: string | null;
  active?: string;
  right?: ReactNode;
}

export default function AppNav({ role, active, right }: Props) {
  const links: { href: string; label: string; key: string }[] = [
    { href: "/", label: "Terminal", key: "terminal" },
    { href: "/dashboard", label: "Dashboard", key: "dashboard" },
    { href: "/learn", label: "Learn", key: "learn" },
  ];
  if (role === "teacher") links.push({ href: "/teacher", label: "Teacher", key: "teacher" });
  if (role === "admin") links.push({ href: "/admin", label: "Admin", key: "admin" });
  if (role) links.push({ href: "/settings", label: "Settings", key: "settings" });

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-edge bg-ink-900 px-3 sm:px-5">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="BashQuest home">
        <span className="grid h-8 w-8 place-items-center rounded-md border border-mint-400/30 bg-mint-400/10 font-mono text-xs font-bold text-mint-400">
          $_
        </span>
        <span className="hidden leading-tight sm:block">
          <span className="block text-sm font-semibold tracking-tight text-slate-100">
            BashQuest
          </span>
          <span className="block text-[11px] text-slate-500">Linux terminal trainer</span>
        </span>
      </Link>
      <nav
        aria-label="Main navigation"
        className="thin-scroll ml-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-xs"
      >
        {links.map((l) => (
          <Link
            key={l.key}
            href={l.href}
            aria-current={active === l.key ? "page" : undefined}
            className={`whitespace-nowrap rounded-md px-2.5 py-1.5 transition-colors ${
              active === l.key
                ? "bg-mint-400/10 font-medium text-mint-300 ring-1 ring-inset ring-mint-400/30"
                : "text-slate-400 hover:bg-ink-800 hover:text-slate-200"
            }`}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="flex shrink-0 items-center gap-2">
        {role ? <NotificationBell /> : null}
        <ThemeToggle />
        {right}
      </div>
    </header>
  );
}
