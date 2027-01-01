"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, Download, RefreshCw } from "lucide-react";
import {
  buildCiSnippet,
  buildSarifReport,
  compileAgentSpec,
  parseAgentSpec,
} from "@/core";
import { useWorkspace } from "@/components/WorkspaceProvider";

type OutputTab = "targets" | "sarif" | "ci";

function downloadText(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function CompilePage() {
  const { report, agentSpecYaml, setAgentSpecYaml, synthesizeSpecFromAudit } =
    useWorkspace();
  const [outputTab, setOutputTab] = useState<OutputTab>("targets");
  const [selectedTargetPath, setSelectedTargetPath] = useState<string>("AGENTS.md");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const parsedSpec = useMemo(() => parseAgentSpec(agentSpecYaml), [agentSpecYaml]);
  const compiledFiles = useMemo(
    () => (parsedSpec.spec ? compileAgentSpec(parsedSpec.spec) : []),
    [parsedSpec.spec]
  );
  const sarifJson = useMemo(
    () => JSON.stringify(buildSarifReport(report), null, 2),
    [report]
  );
  const ciSnippet = useMemo(() => buildCiSnippet(), []);

  const activeTarget =
    compiledFiles.find((f) => f.path === selectedTargetPath) ??
    compiledFiles[0] ??
    null;

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-[#F4F4F5] sm:text-2xl">
            5-Target Compiler & SARIF v2.1.0 Export
          </h1>
          <p className="text-sm text-[#A1A1AA]">
            Edit the canonical <code className="text-[#F59E0B]">.agentspec.yaml</code> manifest to emit synchronized instruction files for all five coding agents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rf-btn rf-btn-secondary"
            onClick={() => synthesizeSpecFromAudit()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Synthesize from Audit</span>
          </button>
          <button
            type="button"
            className="rf-btn rf-btn-primary"
            onClick={() =>
              downloadText("audit.sarif.json", sarifJson, "application/json")
            }
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download SARIF</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: .agentspec.yaml Editor */}
        <section
          aria-label="Canonical agentspec YAML editor"
          className="rf-panel flex flex-col overflow-hidden xl:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-[#2E2E34] bg-[#141417] px-3 py-2">
            <span className="font-mono text-xs font-medium text-[#F59E0B]">
              .agentspec.yaml
            </span>
            <button
              type="button"
              className="rf-btn rf-btn-ghost px-2 py-1 text-xs"
              onClick={() =>
                downloadText(".agentspec.yaml", agentSpecYaml, "text/yaml")
              }
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>Export YAML</span>
            </button>
          </div>
          {parsedSpec.error && (
            <div
              role="alert"
              className="border-b border-[#EF4444]/40 bg-[#EF4444]/15 px-3 py-2 text-xs text-[#FCA5A5]"
            >
              YAML error: {parsedSpec.error}
            </div>
          )}
          <textarea
            aria-label="agentspec YAML manifest editor"
            value={agentSpecYaml}
            onChange={(e) => setAgentSpecYaml(e.target.value)}
            spellCheck={false}
            className="code-input min-h-[460px] w-full flex-1 resize-none bg-[#101012] p-3 text-xs leading-6 text-[#F4F4F5] focus:outline-none"
          />
        </section>

        {/* Right: Compiled Output Tabs / SARIF / CI */}
        <section
          aria-label="Compiled target outputs and exports"
          className="rf-panel flex flex-col overflow-hidden xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2E34] bg-[#141417] px-2.5 py-1.5">
            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: "targets", label: `Compiled Targets (${compiledFiles.length})` },
                  { id: "sarif", label: "audit.sarif.json" },
                  { id: "ci", label: "GitHub Actions CI" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOutputTab(tab.id)}
                  className={`rf-tab rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    outputTab === tab.id
                      ? "border-[#F59E0B]/50 bg-[#202024] text-[#F59E0B]"
                      : "border-transparent text-[#A1A1AA] hover:bg-[#1C1C20] hover:text-[#F4F4F5]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {outputTab === "targets" && activeTarget && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="rf-btn rf-btn-secondary px-2 py-1 text-xs"
                  onClick={() => void handleCopy(activeTarget.path, activeTarget.content)}
                >
                  {copiedKey === activeTarget.path ? (
                    <Check className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{copiedKey === activeTarget.path ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  className="rf-btn rf-btn-secondary px-2 py-1 text-xs"
                  onClick={() =>
                    downloadText(
                      activeTarget.path.split("/").pop() ?? "rules.md",
                      activeTarget.content
                    )
                  }
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  <span>Download</span>
                </button>
              </div>
            )}

            {outputTab === "sarif" && (
              <button
                type="button"
                className="rf-btn rf-btn-secondary px-2 py-1 text-xs"
                onClick={() => void handleCopy("sarif", sarifJson)}
              >
                {copiedKey === "sarif" ? (
                  <Check className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{copiedKey === "sarif" ? "Copied" : "Copy SARIF"}</span>
              </button>
            )}

            {outputTab === "ci" && (
              <button
                type="button"
                className="rf-btn rf-btn-secondary px-2 py-1 text-xs"
                onClick={() => void handleCopy("ci", ciSnippet)}
              >
                {copiedKey === "ci" ? (
                  <Check className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{copiedKey === "ci" ? "Copied" : "Copy YAML"}</span>
              </button>
            )}
          </div>

          {outputTab === "targets" && (
            <>
              <div className="flex items-center gap-1 overflow-x-auto border-b border-[#2E2E34] bg-[#18181B] px-2.5 py-1.5">
                {compiledFiles.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedTargetPath(file.path)}
                    className={`rf-tab rounded border px-2 py-1 font-mono text-[11px] cursor-pointer ${
                      activeTarget?.path === file.path
                        ? "border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#7DD3FC]"
                        : "border-transparent text-[#A1A1AA] hover:bg-[#202024] hover:text-[#F4F4F5]"
                    }`}
                  >
                    {file.path}
                  </button>
                ))}
              </div>
              <pre
                tabIndex={0}
                aria-label={`Compiled output for ${activeTarget?.path ?? "target"}`}
                className="min-h-[420px] flex-1 overflow-auto bg-[#101012] p-4 font-mono text-xs leading-6 text-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              >
                {activeTarget?.content ?? "Fix YAML syntax errors to generate outputs."}
              </pre>
            </>
          )}

          {outputTab === "sarif" && (
            <pre
              tabIndex={0}
              aria-label="SARIF v2.1.0 JSON report"
              className="max-h-[480px] flex-1 overflow-auto bg-[#101012] p-4 font-mono text-xs leading-5 text-[#D4D4D8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              {sarifJson}
            </pre>
          )}

          {outputTab === "ci" && (
            <pre
              tabIndex={0}
              aria-label="GitHub Actions CI workflow YAML"
              className="min-h-[420px] flex-1 overflow-auto bg-[#101012] p-4 font-mono text-xs leading-6 text-[#D4D4D8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              {ciSnippet}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}
