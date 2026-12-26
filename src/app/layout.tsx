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
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="dark light" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('bashquest_theme');document.documentElement.dataset.theme=t==='light'?'light':'dark';}catch(e){document.documentElement.dataset.theme='dark';}})();",
          }}
        />
      </head>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
