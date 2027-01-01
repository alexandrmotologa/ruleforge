"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Search } from "lucide-react";
import { routeTaskToSkills } from "@/core";
import { useWorkspace } from "@/components/WorkspaceProvider";

function cellColor(score: number, isDiag: boolean): string {
  if (isDiag) return "bg-[#202024] text-[#A1A1AA]";
  if (score > 0.65) return "bg-[#EF4444]/30 text-[#FCA5A5] font-semibold";
  if (score > 0.4) return "bg-[#F59E0B]/25 text-[#FCD34D]";
  if (score > 0.15) return "bg-[#38BDF8]/15 text-[#7DD3FC]";
  return "bg-[#141417] text-[#A1A1AA]";
}

export default function SkillsPage() {
  const { report } = useWorkspace();
  const { skills, matrix, collisions } = report.skillMatrix;
  const [query, setQuery] = useState(
    "Fix slow Postgres index query optimization"
  );

  const routed = useMemo(
    () => routeTaskToSkills(skills, query),
    [skills, query]
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-semibold tracking-tight text-[#F4F4F5] sm:text-2xl">
          Skill-Trigger Collision Matrix & Task Router
        </h1>
        <p className="text-sm text-[#A1A1AA]">
          Symmetric BM25/Jaccard overlap scoring across loaded SKILL.md files (threshold &gt; 0.65).
        </p>
      </div>

      {skills.length === 0 ? (
        <div className="rf-panel p-6 text-sm text-[#A1A1AA]">
          No <code className="text-[#F59E0B]">SKILL.md</code> files found in the active bundle. Add one in the Audit Studio or switch to the Monorepo Conflict Demo preset.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Collision Matrix */}
          <section
            aria-label="Skill collision heatmap"
            className="rf-panel p-4 xl:col-span-7"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#F4F4F5]">
                Pairwise Collision Heatmap ({skills.length} x {skills.length})
              </h2>
              <span
                className={`rf-badge ${
                  collisions.length > 0
                    ? "bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/40"
                    : "bg-[#10B981]/15 text-[#6EE7B7] border border-[#10B981]/40"
                }`}
              >
                {collisions.length} Collision{collisions.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead>
                  <tr>
                    <th className="border border-[#2E2E34] bg-[#141417] px-2.5 py-2 text-left text-[#A1A1AA]">
                      SKILL.md
                    </th>
                    {skills.map((s) => (
                      <th
                        key={s.id}
                        className="border border-[#2E2E34] bg-[#141417] px-2.5 py-2 text-center text-[#F4F4F5]"
                      >
                        {s.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {skills.map((rowSkill, r) => (
                    <tr key={rowSkill.id}>
                      <th className="border border-[#2E2E34] bg-[#141417] px-2.5 py-2 text-left font-medium text-[#F4F4F5] whitespace-nowrap">
                        {rowSkill.name}
                      </th>
                      {skills.map((colSkill, c) => {
                        const score = matrix[r]?.[c] ?? 0;
                        return (
                          <td
                            key={colSkill.id}
                            className={`border border-[#2E2E34] px-2.5 py-2 text-center ${cellColor(
                              score,
                              r === c
                            )}`}
                          >
                            {r === c ? "1.00" : score.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {collisions.length > 0 && (
              <div className="mt-4 space-y-2.5">
                {collisions.map((c) => (
                  <div
                    key={`${c.skillA}-${c.skillB}`}
                    className="rounded-md border border-[#EF4444]/35 bg-[#1B1214] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#FCA5A5]">
                        {c.skillA} vs {c.skillB}
                      </span>
                      <span className="font-mono text-[#FCA5A5]">
                        score {c.score.toFixed(2)} (BM25 {c.bm25Score.toFixed(2)} | Jaccard{" "}
                        {c.jaccardScore.toFixed(2)})
                      </span>
                    </div>
                    <p className="mt-1 text-[#D4D4D8]">
                      Shared terms:{" "}
                      <span className="font-mono text-[#F4F4F5]">
                        {c.sharedTerms.join(", ") || "none"}
                      </span>
                    </p>
                    <div className="mt-2 space-y-1 font-mono text-[11px] text-[#FCD34D]">
                      <div>+ {c.skillA}: {c.suggestedNegativeA}</div>
                      <div>+ {c.skillB}: {c.suggestedNegativeB}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Task Routing Simulator */}
          <section
            aria-label="Live task routing simulator"
            className="rf-panel flex flex-col gap-3 p-4 xl:col-span-5"
          >
            <h2 className="font-display text-base font-semibold text-[#F4F4F5]">
              Live Task Routing Simulator
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Type a developer task prompt to preview ranked BM25 activation probabilities.
            </p>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]"
                aria-hidden="true"
              />
              <label htmlFor="task-query-input" className="sr-only">
                Developer task prompt
              </label>
              <input
                id="task-query-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g., Audit keyboard focus rings in React modal"
                className="w-full rounded-md border border-[#2E2E34] bg-[#101012] py-2 pl-9 pr-3 text-sm text-[#F4F4F5] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>

            {routed.ambiguous && routed.warning ? (
              <div className="flex items-start gap-2 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-2.5 text-xs text-[#FCD34D]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{routed.warning}</span>
              </div>
            ) : routed.matches[0]?.rawScore > 0 ? (
              <div className="flex items-center gap-2 rounded-md border border-[#10B981]/35 bg-[#10B981]/10 p-2.5 text-xs text-[#6EE7B7]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Clear winner: <strong>{routed.matches[0].skill.name}</strong> (
                  {routed.matches[0].probability.toFixed(1)}%)
                </span>
              </div>
            ) : null}

            <div className="space-y-2.5">
              {routed.matches.map((m) => (
                <div
                  key={m.skill.id}
                  className="rounded-md border border-[#2E2E34] bg-[#101012] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-medium text-[#F4F4F5]">
                      {m.skill.name}
                    </span>
                    <span className="font-mono text-xs text-[#F59E0B]">
                      {m.probability.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#202024]">
                    <div
                      className="h-full bg-[#F59E0B] transition-all"
                      style={{ width: `${Math.min(100, m.probability)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 text-[11px] text-[#A1A1AA]">
                    Matched terms:{" "}
                    <span className="font-mono text-[#D4D4D8]">
                      {m.matchedTerms.length > 0
                        ? m.matchedTerms.join(", ")
                        : "none"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
