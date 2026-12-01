import type { Metadata } from "next";
import "./globals.css";
import { APP_NAME, APP_OWNER, APP_TAGLINE } from "@/config/app";
import { AtlasMark } from "@/ui/shell/AtlasMark";
import { Crumb } from "@/ui/shell/Crumb";
import { TabBar } from "@/ui/shell/TabBar";
import { THEME_INIT_SCRIPT, ThemeToggle } from "@/ui/shell/ThemeToggle";

export const metadata: Metadata = { title: `${APP_NAME} by ${APP_OWNER}`, description: APP_TAGLINE };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen">
        <header className="sticky top-0 z-30 border-b border-border bg-surface">
          <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-4 px-4 sm:px-6">
            <div className="flex items-center gap-2" aria-label={APP_NAME}>
              <AtlasMark />
              <span className="text-lg font-semibold tracking-[0.06em] text-text">{APP_NAME}</span>
            </div>
            <div className="flex min-w-0 items-center border-l border-border pl-4 text-sm">
              <Crumb />
            </div>
            <div className="ml-auto">
              <ThemeToggle />
            </div>
          </div>
        </header>
        <TabBar />
        <main className="mx-auto max-w-[1280px] px-4 pb-12 pt-6 sm:px-6 sm:pb-16 sm:pt-8">{children}</main>
        <footer className="mx-auto flex max-w-[1280px] items-center justify-end gap-1.5 px-4 pb-8 pt-6 text-xs font-medium text-subtle sm:px-6">
          <span>{APP_NAME} by</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo-light h-3 w-auto" src="/brand/scoop-logo-light.svg" alt={APP_OWNER} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo-dark h-3 w-auto" src="/brand/scoop-logo-dark.svg" alt="" aria-hidden="true" />
        </footer>
      </body>
    </html>
  );
}
