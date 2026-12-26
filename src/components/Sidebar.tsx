"use client";

import { useEffect, useMemo, useState } from "react";
import { CHALLENGES, type Chapter } from "@/engine";

interface Props {
  chapters: Chapter[];
  completed: Set<string>;
  challenges: Set<string>;
  activeId: string;
  onSelect: (id: string) => void;
  open: boolean;
  customQuests?: { id: string; title: string; xp: number }[];
}

export default function Sidebar({
  chapters,
  completed,
  challenges,
  activeId,
  onSelect,
  open,
  customQuests = [],
}: Props) {
  const [query, setQuery] = useState("");
  const [openChapters, setOpenChapters] = useState<Set<number>>(() => {
    const active = chapters.find((c) => c.quests.some((q) => q.id === activeId));
    return new Set(active ? [active.id] : []);
  });

  useEffect(() => {
    const active = chapters.find((c) => c.quests.some((q) => q.id === activeId));
    if (!active) return;
    setOpenChapters((prev) => {
      if (prev.has(active.id)) return prev;
      const next = new Set(prev);
      next.add(active.id);
      return next;
    });
  }, [activeId, chapters]);

  const q = query.trim().toLowerCase();
  const totalQuests = useMemo(
    () => chapters.reduce((sum, ch) => sum + ch.quests.length, 0),
    [chapters],
  );

  const filtered = useMemo(() => {
    if (!q) return chapters;
    return chapters
      .map((ch) => {
        const chapterHit = `${ch.title} ${ch.subtitle} ${ch.badge}`.toLowerCase().includes(q);
        const quests = chapterHit
          ? ch.quests
          : ch.quests.filter((quest) =>
              `${quest.title} ${quest.brief}`.toLowerCase().includes(q),
            );
        return { ...ch, quests };
      })
      .filter((ch) => ch.quests.length > 0);
  }, [chapters, q]);

  const filteredChallenges = useMemo(() => {
    if (!q) return CHALLENGES;
    return CHALLENGES.filter((c) =>
      `${c.title} ${c.brief} ${c.topic}`.toLowerCase().includes(q),
    );
  }, [q]);

  const filteredCustom = useMemo(() => {
    if (!q) return customQuests;
    return customQuests.filter((c) => `${c.title} class quest`.toLowerCase().includes(q));
  }, [customQuests, q]);

  const toggleChapter = (id: number) => {
    setOpenChapters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const doneQuests = chapters.reduce(
    (sum, ch) => sum + ch.quests.filter((quest) => completed.has(quest.id)).length,
    0,
  );

  return (
    <aside
      className={`${
        open ? "fixed inset-y-0 left-0 z-40 flex shadow-2xl" : "hidden"
      } w-[300px] shrink-0 flex-col border-r border-edge bg-ink-900 lg:static lg:flex lg:shadow-none`}
    >
      <div className="space-y-2 border-b border-edge p-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Quests
          </span>
          <span className="text-[11px] tabular-nums text-slate-500">
            {doneQuests}/{totalQuests} done
          </span>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search quests…"
          aria-label="Search quests"
          className="w-full rounded-md border border-edge bg-ink-950 px-2.5 py-1.5 text-sm text-slate-200 placeholder:text-slate-600 outline-none transition-colors focus:border-mint-400/60"
        />
      </div>

      <nav className="thin-scroll flex-1 space-y-1.5 overflow-y-auto p-2">
        {filtered.map((ch) => {
          const doneCount = ch.quests.filter((quest) => completed.has(quest.id)).length;
          const badgeEarned = doneCount === ch.quests.length && ch.quests.length > 0;
          const expanded = q ? true : openChapters.has(ch.id);
          const hasActive = ch.quests.some((quest) => quest.id === activeId);

          return (
            <div
              key={ch.id}
              className={`overflow-hidden rounded-lg border bg-ink-850 ${
                hasActive ? "border-mint-400/30" : "border-edge/70"
              }`}
            >
              <button
                type="button"
                onClick={() => toggleChapter(ch.id)}
                aria-expanded={expanded}
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-ink-800"
              >
                <span className="text-base leading-none" aria-hidden>
                  {ch.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-slate-200">
                    <span className="text-slate-500">Ch. {ch.id}</span> · {ch.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                    {doneCount}/{ch.quests.length} quests ·{" "}
                    <span className={badgeEarned ? "text-amber-300" : ""}>
                      {badgeEarned ? "🏅" : "🔒"} {ch.badge}
                    </span>
                  </span>
                </span>
                <span
                  className={`shrink-0 text-[10px] text-slate-500 transition-transform ${
                    expanded ? "rotate-180" : ""
                  }`}
                  aria-hidden
                >
                  ▼
                </span>
              </button>

              {expanded && (
                <ul className="space-y-0.5 border-t border-edge/70 p-1.5">
                  {ch.quests.map((quest) => {
                    const done = completed.has(quest.id);
                    const active = quest.id === activeId;
                    return (
                      <li key={quest.id}>
                        <button
                          type="button"
                          onClick={() => onSelect(quest.id)}
                          className={`group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
                            active
                              ? "bg-mint-400/10 text-mint-300 ring-1 ring-inset ring-mint-400/30"
                              : "text-slate-400 hover:bg-ink-800 hover:text-slate-200"
                          }`}
                        >
                          <span
                            className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[10px] leading-none ${
                              done
                                ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-300"
                                : active
                                  ? "border-mint-400 text-transparent"
                                  : "border-slate-600 text-transparent"
                            }`}
                            aria-hidden
                          >
                            ✓
                          </span>
                          <span
                            className={`min-w-0 flex-1 truncate ${
                              done ? "text-slate-500 line-through decoration-slate-700" : ""
                            }`}
                          >
                            {quest.title}
                          </span>
                          <span className="shrink-0 text-[10px] tabular-nums text-slate-600 group-hover:text-slate-500">
                            {quest.xp} XP
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}

        {filteredChallenges.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-400/20 bg-ink-850">
            <div className="flex items-center justify-between border-b border-edge/70 px-3 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/90">
                🔥 Open challenges
              </span>
              <span className="text-[11px] tabular-nums text-slate-500">
                {CHALLENGES.filter((c) => challenges.has(c.id)).length}/{CHALLENGES.length}
              </span>
            </div>
            <ul className="space-y-0.5 p-1.5">
              {filteredChallenges.map((c) => {
                const done = challenges.has(c.id);
                const active = c.id === activeId;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(c.id)}
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
                        active
                          ? "bg-amber-400/10 text-amber-200 ring-1 ring-inset ring-amber-400/30"
                          : "text-slate-400 hover:bg-ink-800 hover:text-slate-200"
                      }`}
                    >
                      <span
                        className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[10px] leading-none ${
                          done
                            ? "border-amber-400/60 bg-amber-400/20 text-amber-300"
                            : "border-slate-600 text-transparent"
                        }`}
                        aria-hidden
                      >
                        ✓
                      </span>
                      <span
                        className={`min-w-0 flex-1 truncate ${
                          done ? "text-slate-500 line-through decoration-slate-700" : ""
                        }`}
                      >
                        {c.title}
                      </span>
                      <span className="shrink-0 text-[10px] tabular-nums text-slate-600">
                        {c.xp} XP
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {filteredCustom.length > 0 && (
          <div className="mt-3 rounded-lg border border-mint-400/20 bg-ink-850">
            <div className="flex items-center justify-between border-b border-edge/70 px-3 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-mint-300">
                🧩 Class quests
              </span>
              <span className="text-[11px] tabular-nums text-slate-500">
                {customQuests.filter((c) => completed.has(c.id)).length}/{customQuests.length}
              </span>
            </div>
            <ul className="space-y-0.5 p-1.5">
              {filteredCustom.map((c) => {
                const done = completed.has(c.id);
                const active = c.id === activeId;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(c.id)}
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
                        active
                          ? "bg-mint-400/10 text-mint-300 ring-1 ring-inset ring-mint-400/30"
                          : "text-slate-400 hover:bg-ink-800 hover:text-slate-200"
                      }`}
                    >
                      <span
                        className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[10px] leading-none ${
                          done
                            ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-300"
                            : "border-slate-600 text-transparent"
                        }`}
                        aria-hidden
                      >
                        ✓
                      </span>
                      <span
                        className={`min-w-0 flex-1 truncate ${
                          done ? "text-slate-500 line-through decoration-slate-700" : ""
                        }`}
                      >
                        {c.title}
                      </span>
                      <span className="shrink-0 text-[10px] tabular-nums text-slate-600">
                        {c.xp} XP
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {filtered.length === 0 && filteredChallenges.length === 0 && filteredCustom.length === 0 && (
          <p className="px-3 py-8 text-center text-sm text-slate-500">
            No quests match “{query}”.
          </p>
        )}
      </nav>
    </aside>
  );
}
