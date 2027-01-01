"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileCode2, GitCompareArrows, Layers, ShieldAlert } from "lucide-react";
import { useWorkspace } from "./WorkspaceProvider";

const NAV_ITEMS = [
  { href: "/", label: "Audit Studio", icon: ShieldAlert },
  { href: "/skills", label: "Skill Router", icon: GitCompareArrows },
  { href: "/compile", label: "Compile & SARIF", icon: Layers },
];

export function NavBar() {
  const pathname = usePathname();
  const { report } = useWorkspace();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const criticalCount = report.counts.critical + report.counts.high;

  return (
    <header className="sticky top-0 z-30 border-b border-[#2E2E34] bg-[#101012]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-5 gap-y-2">
          <Link
            href="/"
            className="rf-tab text-[#F4F4F5] hover:text-[#F59E0B] transition-colors"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]">
              <FileCode2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-base font-semibold tracking-tight">
              ruleforge
            </span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rf-tab rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
                    active
                      ? "bg-[#202024] text-[#F59E0B] border border-[#F59E0B]/40"
                      : "text-[#A1A1AA] border border-transparent hover:bg-[#18181B] hover:text-[#F4F4F5]"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`rf-badge ${
              criticalCount > 0
                ? "bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35"
                : "bg-[#10B981]/15 text-[#6EE7B7] border border-[#10B981]/35"
            }`}
          >
            {criticalCount > 0
              ? `${criticalCount} Critical/High`
              : "Clean Bundle"}
          </span>
          <span
            suppressHydrationWarning
            className="rf-badge hidden border border-[#2E2E34] bg-[#18181B] text-[#A1A1AA] sm:inline-flex"
          >
            {mounted
              ? `${report.bundleStats.fileCount} files | ${report.durationMs} ms`
              : `${report.bundleStats.fileCount} files`}
          </span>
        </div>
      </div>
    </header>
  );
}
