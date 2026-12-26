"use client";

import type { ReactNode } from "react";

/** Render text with `backtick` segments as inline code. */
export function RichText({ text }: { text: string }) {
  const parts = text.split("`");
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <code
            key={i}
            className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[0.85em] text-mint-300 ring-1 ring-inset ring-edge"
          >
            {part}
          </code>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

interface Props {
  eyebrow: string;
  icon: string;
  title: string;
  brief: string;
  xp: number;
  completed: boolean;
  hint?: string;
  hintOpen?: boolean;
  onToggleHint?: () => void;
  onNext?: () => void;
  hasNext?: boolean;
  nextLabel?: string;
  extra?: ReactNode;
}

export default function QuestCard({
  eyebrow,
  icon,
  title,
  brief,
  xp,
  completed,
  hint,
  hintOpen,
  onToggleHint,
  onNext,
  hasNext,
  nextLabel = "Next quest →",
  extra,
}: Props) {
  return (
    <section className="border-b border-edge bg-ink-900/80 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
            <span aria-hidden>{icon}</span>
            <span>{eyebrow}</span>
            {completed && (
              <span className="animate-pop rounded-full bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
                ✓ Completed
              </span>
            )}
          </div>
          <h2 className="mt-1 text-base font-semibold text-slate-100 sm:text-lg">{title}</h2>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-md border border-amber-400/20 bg-amber-400/10 px-2 py-1 text-xs font-semibold tabular-nums text-amber-300">
            +{xp} XP
          </span>
          {completed && hasNext && onNext && (
            <button
              type="button"
              onClick={onNext}
              className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 transition-colors hover:bg-mint-300"
            >
              {nextLabel}
            </button>
          )}
        </div>
      </div>

      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
        <RichText text={brief} />
      </p>

      {hint !== undefined && onToggleHint && (
        <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <button
            type="button"
            onClick={onToggleHint}
            className="text-xs font-medium text-slate-400 transition-colors hover:text-mint-300"
          >
            {hintOpen ? "Hide hint" : "Show hint"}
          </button>
          {hintOpen && (
            <span className="text-xs leading-relaxed text-slate-400">
              <span aria-hidden>💡 </span>
              <RichText text={hint} />
            </span>
          )}
        </div>
      )}

      {extra}
    </section>
  );
}
