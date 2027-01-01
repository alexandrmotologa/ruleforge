import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { NavBar } from "@/components/NavBar";
import { WorkspaceProvider } from "@/components/WorkspaceProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ruleforge | Coding-Agent Rule Compiler & Security Linter",
  description:
    "Static compiler, contradiction detector, BM25 skill-trigger evaluator, Turn-1 token auditor, and SARIF v2.1.0 security linter for AGENTS.md, CLAUDE.md, .mdc, copilot-instructions.md, and SKILL.md.",
  openGraph: {
    title: "ruleforge | Coding-Agent Rule Compiler & Security Linter",
    description:
      "Audit coding-agent instruction files locally in browser memory. Detect glob contradictions, skill collisions, Turn-1 bloat, and supply-chain payloads.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-screen bg-[#101012] text-[#F4F4F5] antialiased">
        <ErrorBoundary>
          <WorkspaceProvider>
            <div className="flex min-h-screen flex-col">
              <NavBar />
              <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">
                {children}
              </main>
              <footer className="border-t border-[#2E2E34] bg-[#101012] px-4 py-3 text-xs text-[#A1A1AA] sm:px-6">
                <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
                  <span>
                    ruleforge runs 100% locally in browser memory. No files leave your device.
                  </span>
                  <span className="font-mono text-[#71717A]">
                    SARIF v2.1.0 | 5-Target Compiler | Stateless Engine
                  </span>
                </div>
              </footer>
            </div>
          </WorkspaceProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
