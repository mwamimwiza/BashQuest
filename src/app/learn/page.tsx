import Link from "next/link";
import { CHAPTERS, CHALLENGES, COMMANDS } from "@/engine";
import AppNav from "@/components/AppNav";
import { RichText } from "@/components/QuestCard";

export const metadata = {
  title: "Learn — BashQuest",
};

export default function LearnPage() {
  const commands = Object.entries(COMMANDS)
    .map(([name, def]) => ({ name, desc: def.desc, usage: def.usage }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="min-h-dvh bg-ink-950 text-slate-200">
      <AppNav active="learn" />

      <main id="main-content" className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 lg:py-8">
        <section>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Guided lessons & cheat sheet
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Read a short lesson, check the command reference, then practice in the terminal. The
            cheat sheet lists every command the BashQuest sandbox supports.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <a
              href="#cheatsheet"
              className="rounded-md border border-edge px-3 py-1.5 text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
            >
              Jump to cheat sheet ↓
            </a>
            <Link
              href="/dashboard"
              className="rounded-md border border-edge px-3 py-1.5 text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
            >
              Chapters
            </Link>
            <Link
              href="/"
              className="rounded-md bg-mint-400 px-3 py-1.5 font-semibold text-ink-950 hover:bg-mint-300"
            >
              Open terminal →
            </Link>
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">Guided lessons</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Each chapter starts with a short explanation and a set of practice quests.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {CHAPTERS.map((ch) => (
              <article key={ch.id} className="rounded-xl border border-edge bg-ink-900 p-4">
                <div className="flex items-start gap-3">
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-edge bg-ink-850 text-lg"
                    aria-hidden
                  >
                    {ch.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Lesson {ch.id}
                    </div>
                    <h3 className="text-base font-semibold text-slate-100">{ch.title}</h3>
                    <p className="text-xs text-slate-500">{ch.subtitle}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">
                  <RichText text={ch.explanation} />
                </p>
                <details className="mt-3 text-xs text-slate-400">
                  <summary className="cursor-pointer text-slate-400 hover:text-mint-300">
                    Practice quests ({ch.quests.length})
                  </summary>
                  <ul className="mt-2 space-y-1.5">
                    {ch.quests.map((q) => (
                      <li key={q.id} className="flex items-start justify-between gap-2">
                        <Link
                          href={`/?quest=${encodeURIComponent(q.id)}`}
                          className="text-slate-300 hover:text-mint-300"
                        >
                          {q.title}
                        </Link>
                        <span className="shrink-0 text-slate-600">{q.xp} XP</span>
                      </li>
                    ))}
                  </ul>
                </details>
                <Link
                  href={`/chapters/${ch.id}`}
                  className="mt-3 inline-block text-xs font-medium text-mint-300 hover:text-mint-200"
                >
                  Open lesson {ch.id} →
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-amber-400/20 bg-ink-900 p-4 sm:p-5">
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">
            🔥 Open challenges
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Extra tasks with no hints. Look here after you finish a topic and want a harder test.
          </p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {CHALLENGES.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/?quest=${encodeURIComponent(c.id)}`}
                  className="flex items-start justify-between gap-2 rounded-lg border border-edge bg-ink-850 px-3 py-2 text-sm hover:border-amber-400/40"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-200">{c.title}</span>
                    <span className="block text-[11px] text-slate-500">{c.topic}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-amber-300">{c.xp} XP</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section id="cheatsheet" className="scroll-mt-20">
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">Cheat sheet</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {commands.length} commands are available in the sandbox. Type <code>help</code> in the
            terminal for the same list.
          </p>
          <div className="mt-4 overflow-x-auto rounded-xl border border-edge bg-ink-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-edge text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Command</th>
                  <th className="px-4 py-2.5">Usage</th>
                  <th className="px-4 py-2.5">What it does</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge/60">
                {commands.map((c) => (
                  <tr key={c.name} className="align-top hover:bg-ink-850/60">
                    <td className="whitespace-nowrap px-4 py-2 font-mono text-xs text-mint-300">
                      {c.name}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs text-slate-400">{c.usage || c.name}</td>
                    <td className="px-4 py-2 text-slate-300">{c.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
