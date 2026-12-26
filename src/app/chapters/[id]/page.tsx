import { notFound } from "next/navigation";
import ChapterDetail from "@/components/ChapterDetail";
import { CHAPTERS } from "@/engine";

export function generateStaticParams() {
  return CHAPTERS.map((c) => ({ id: String(c.id) }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const chapter = CHAPTERS.find((c) => String(c.id) === id);
  return {
    title: chapter ? `Chapter ${chapter.id}: ${chapter.title} — BashQuest` : "Chapter — BashQuest",
  };
}

export default async function ChapterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const num = Number(id);
  if (!Number.isInteger(num) || !CHAPTERS.some((c) => c.id === num)) notFound();
  return <ChapterDetail chapterId={num} />;
}
