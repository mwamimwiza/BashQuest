import type { Metadata } from "next";
import { CHAPTER_COUNT, QUEST_COUNT } from "@/engine";
import "./globals.css";

export const metadata: Metadata = {
  title: "BashQuest — Learn Linux in the terminal",
  description: `A gamified Linux terminal trainer with ${CHAPTER_COUNT} chapters, ${QUEST_COUNT} quests, a virtual filesystem and saved progress.`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
