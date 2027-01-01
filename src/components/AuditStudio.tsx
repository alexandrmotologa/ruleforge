"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FilePlus2,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { RULE_PRESETS, type Finding, type RuleFileInput } from "@/core";
import { useWorkspace } from "./WorkspaceProvider";

type FilterTab = "all" | "contradiction" | "security" | "bloat_skills";

function severityBadgeClass(severity: Finding["severity"]): string {
  switch (severity) {
    case "critical":
      return "bg-[#EF4444]/20 text-[#FCA5A5] border border-[#EF4444]/40";
    case "high":
      return "bg-[#F59E0B]/20 text-[#FCD34D] border border-[#F59E0B]/40";
    case "medium":
      return "bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/35";
    default:
      return "bg-[#202024] text-[#A1A1AA] border border-[#2E2E34]";
  }
}

export function AuditStudio() {
  const {
    presetId,
    files,
    activeFilePath,
    report,
    uploadError,
    setActiveFilePath,
    selectPreset,
    updateFileContent,
    addFile,
    removeFile,
    importFiles,
    synthesizeSpecFromAudit,
    clearUploadError,
  } = useWorkspace();

  const [filter, setFilter] = useState<FilterTab>("all");
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showNewFileModal, setShowNewFileModal] = useState(false);
  const [newFilePath, setNewFilePath] = useState(".cursor/rules/custom.mdc");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeFile =
    files.find((f) => f.path === activeFilePath) ?? files[0] ?? null;

  const filteredFindings = useMemo(() => {
    if (filter === "all") return report.findings;
    if (filter === "contradiction") return report.conflicts;
    if (filter === "security") return report.securityFindings;
    return report.findings.filter(
      (f) => f.category === "token_bloat" || f.category === "skill_collision"
    );
  }, [filter, report]);

  const selectedFinding = useMemo(
    () => report.findings.find((f) => f.id === selectedFindingId) ?? filteredFindings[0] ?? null,
    [report.findings, selectedFindingId, filteredFindings]
  );

  useEffect(() => {
    if (!showNewFileModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowNewFileModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showNewFileModal]);

  const handleReadDroppedFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const incoming: RuleFileInput[] = [];
      for (const file of Array.from(fileList)) {
        const lower = file.name.toLowerCase();
        if (
          !lower.endsWith(".md") &&
          !lower.endsWith(".mdc") &&
          !lower.endsWith(".yaml") &&
          !lower.endsWith(".yml") &&
          !lower.endsWith(".txt")
        ) {
          continue;
        }
        const text = await file.text();
        const relativePath =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
          file.name;
        incoming.push({ path: relativePath, content: text });
      }
      if (incoming.length > 0) {
        importFiles(incoming);
      }
    },
    [importFiles]
  );

  const handleAddFileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFilePath.trim()) return;
    addFile(
      newFilePath.trim(),
      newFilePath.trim().endsWith(".mdc")
        ? `---\ndescription: Scoped rules\nglobs: "src/**/*.ts"\nalwaysApply: false\n---\n\n- Always keep modules strictly typed.\n`
        : `# Custom Instructions\n\n- Always validate external inputs.\n`
    );
    setShowNewFileModal(false);
  };

  const lineCount = activeFile ? activeFile.content.split("\n").length : 1;

  return (
    <div className="space-y-4">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-[#F4F4F5] sm:text-2xl">
            Multi-File Rule Audit Studio
          </h1>
          <p className="text-sm text-[#A1A1AA]">
            Detect cross-scope contradictions, hidden supply-chain payloads, and Turn-1 token bloat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="preset-select" className="sr-only">
            Select repository preset
          </label>
          <select
            id="preset-select"
            value={presetId === "custom" ? "" : presetId}
            onChange={(e) => e.target.value && selectPreset(e.target.value)}
            className="max-w-full rounded-md border border-[#2E2E34] bg-[#18181B] px-3 py-1.5 text-sm text-[#F4F4F5] focus:border-[#F59E0B] focus:outline-none"
          >
            {presetId === "custom" && (
              <option value="">Custom Uploaded Bundle</option>
            )}
            {RULE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".md,.mdc,.yaml,.yml,.txt"
            className="hidden"
            onChange={(e) => {
              void handleReadDroppedFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="rf-btn rf-btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload Files</span>
          </button>

          <Link
            href="/compile"
            className="rf-btn rf-btn-primary"
            onClick={() => synthesizeSpecFromAudit()}
          >
            <span>Compile Unified Bundle</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FCD34D]"
        >
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={clearUploadError}
            className="rf-btn rf-btn-ghost p-1"
            aria-label="Dismiss upload message"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {report.bundleStats.truncated && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FCD34D]"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Bundle truncated: safety limits (max 25 files, 60 KB/file, 500 KB total) skipped one or more files.
          </span>
        </div>
      )}

      {/* KPI Strip */}
      <section
        aria-label="Audit summary metrics"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5"
      >
        <div className="rf-panel p-3.5">
          <div className="text-xs font-medium text-[#A1A1AA]">Health Score</div>
          <div
            className={`rf-kpi-value mt-1 ${
              report.healthScore >= 80
                ? "text-[#10B981]"
                : report.healthScore >= 50
                  ? "text-[#F59E0B]"
                  : "text-[#EF4444]"
            }`}
          >
            {report.healthScore}
            <span className="ml-0.5 text-sm font-normal text-[#A1A1AA]">/100</span>
          </div>
        </div>

        <div className="rf-panel p-3.5">
          <div className="text-xs font-medium text-[#A1A1AA]">Conflicts</div>
          <div
            className={`rf-kpi-value mt-1 ${
              report.counts.conflicts > 0 ? "text-[#F59E0B]" : "text-[#10B981]"
            }`}
          >
            {report.counts.conflicts}
          </div>
        </div>

        <div className="rf-panel p-3.5">
          <div className="text-xs font-medium text-[#A1A1AA]">Security Findings</div>
          <div
            className={`rf-kpi-value mt-1 ${
              report.counts.security > 0 ? "text-[#EF4444]" : "text-[#10B981]"
            }`}
          >
            {report.counts.security}
          </div>
        </div>

        <div className="rf-panel p-3.5">
          <div className="text-xs font-medium text-[#A1A1AA]">Always-On Tokens</div>
          <div
            className={`rf-kpi-value mt-1 ${
              report.tokenProfile.alwaysOnTokens > 5000
                ? "text-[#EF4444]"
                : report.tokenProfile.alwaysOnTokens > 2500
                  ? "text-[#F59E0B]"
                  : "text-[#F4F4F5]"
            }`}
          >
            {report.tokenProfile.alwaysOnTokens.toLocaleString("en-US")}
          </div>
        </div>

        <div className="rf-panel col-span-2 p-3.5 md:col-span-1">
          <div className="text-xs font-medium text-[#A1A1AA]">Savings Potential</div>
          <div className="rf-kpi-value mt-1 text-[#38BDF8]">
            {report.tokenProfile.estimatedSavingsPct}%
          </div>
        </div>
      </section>

      {/* Main Split Workbench */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Multi-File Editor with drag-and-drop */}
        <section
          aria-label="Instruction file editor"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleReadDroppedFiles(e.dataTransfer.files);
          }}
          className={`rf-panel flex min-w-0 max-w-full flex-col overflow-hidden xl:col-span-6 ${
            isDragging ? "border-[#F59E0B] ring-1 ring-[#F59E0B]/40" : ""
          }`}
        >
          {/* File Tab Strip */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[#2E2E34] bg-[#141417] px-2 py-1.5">
            {files.map((file) => {
              const active = activeFile?.path === file.path;
              const fileFindings = report.findings.filter((f) =>
                f.locations.some((l) => l.file === file.path)
              );
              const shortName = file.path.split("/").pop() ?? file.path;
              return (
                <div
                  key={file.path}
                  className={`rf-tab rounded-md border px-2.5 py-1 text-xs transition-colors ${
                    active
                      ? "border-[#F59E0B]/50 bg-[#202024] text-[#F4F4F5]"
                      : "border-transparent bg-transparent text-[#A1A1AA] hover:bg-[#1C1C20] hover:text-[#F4F4F5]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveFilePath(file.path)}
                    className="rf-tab cursor-pointer"
                    title={file.path}
                  >
                    <span className="font-mono">{shortName}</span>
                    {fileFindings.length > 0 && (
                      <span
                        className={`rounded px-1 py-0.5 font-mono text-[10px] leading-none ${
                          fileFindings.some((f) => f.severity === "critical")
                            ? "bg-[#EF4444]/25 text-[#FCA5A5]"
                            : "bg-[#F59E0B]/25 text-[#FCD34D]"
                        }`}
                      >
                        {fileFindings.length}
                      </span>
                    )}
                  </button>
                  {files.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeFile(file.path)}
                      className="ml-0.5 text-[#71717A] hover:text-[#EF4444]"
                      aria-label={`Remove ${file.path}`}
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setShowNewFileModal(true)}
              className="rf-btn rf-btn-ghost ml-auto px-2 py-1 text-xs"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                New File<span className="sr-only"> (add instruction file)</span>
              </span>
            </button>
          </div>

          {/* Active File Meta Strip */}
          {activeFile && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2E34] bg-[#18181B] px-3 py-1.5 text-[11px] font-mono text-[#A1A1AA]">
              <span className="truncate">{activeFile.path}</span>
              <span className="whitespace-nowrap">
                {lineCount} lines | ~
                {report.tokenProfile.byFile.find((f) => f.file === activeFile.path)
                  ?.tokens ?? 0}{" "}
                tokens
              </span>
            </div>
          )}

          {/* Code Editor Area */}
          {activeFile ? (
            <div className="relative flex min-h-[380px] min-w-0 flex-1 overflow-hidden bg-[#101012]">
              <div
                aria-hidden="true"
                className="shrink-0 select-none border-r border-[#2E2E34] bg-[#161619] px-2.5 py-3 text-right font-mono text-xs leading-6 text-[#A1A1AA]"
              >
                {Array.from({ length: lineCount }, (_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>
              <textarea
                aria-label={`Editor for ${activeFile.path}`}
                value={activeFile.content}
                onChange={(e) =>
                  updateFileContent(activeFile.path, e.target.value)
                }
                wrap="off"
                spellCheck={false}
                className="code-input min-h-[380px] min-w-0 flex-1 resize-none overflow-x-auto whitespace-pre bg-[#101012] p-3 text-xs leading-6 text-[#F4F4F5] focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex min-h-[380px] items-center justify-center p-6 text-sm text-[#A1A1AA]">
              Drop `.md`, `.mdc`, or `.yaml` rule files here to start auditing.
            </div>
          )}
        </section>

        {/* Right: Findings List & Line-Level Inspector */}
        <section
          aria-label="Audit findings and inspector"
          className="rf-panel flex min-w-0 max-w-full flex-col overflow-hidden xl:col-span-6"
        >
          {/* Filter Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[#2E2E34] bg-[#141417] px-2.5 py-1.5">
            {(
              [
                { id: "all", label: `All (${report.findings.length})` },
                {
                  id: "contradiction",
                  label: `Conflicts (${report.counts.conflicts})`,
                },
                {
                  id: "security",
                  label: `Security (${report.counts.security})`,
                },
                {
                  id: "bloat_skills",
                  label: `Tokens & Skills (${
                    report.findings.filter(
                      (f) =>
                        f.category === "token_bloat" ||
                        f.category === "skill_collision"
                    ).length
                  })`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rf-tab rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  filter === tab.id
                    ? "border-[#F59E0B]/50 bg-[#202024] text-[#F59E0B]"
                    : "border-transparent text-[#A1A1AA] hover:bg-[#1C1C20] hover:text-[#F4F4F5]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Findings List */}
          <div className="max-h-[260px] divide-y divide-[#2E2E34] overflow-y-auto">
            {filteredFindings.length === 0 ? (
              <div className="flex items-center gap-2 p-6 text-sm text-[#6EE7B7]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>No findings in this category. Bundle looks clean.</span>
              </div>
            ) : (
              filteredFindings.map((finding) => {
                const isSelected = selectedFinding?.id === finding.id;
                return (
                  <button
                    key={finding.id}
                    type="button"
                    onClick={() => {
                      setSelectedFindingId(finding.id);
                      if (finding.locations[0]?.file) {
                        setActiveFilePath(finding.locations[0].file);
                      }
                    }}
                    className={`flex w-full flex-col gap-1 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#202024] border-l-2 border-l-[#F59E0B]"
                        : "hover:bg-[#1C1C20]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rf-badge ${severityBadgeClass(finding.severity)}`}>
                        {finding.severity}
                      </span>
                      <span className="font-mono text-[11px] text-[#A1A1AA]">
                        {finding.ruleId}
                      </span>
                      {finding.locations[0] && (
                        <span className="ml-auto font-mono text-[11px] text-[#A1A1AA]">
                          {finding.locations[0].file}:{finding.locations[0].line}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-medium text-[#F4F4F5]">
                      {finding.title}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Detail Inspector */}
          <div className="flex-1 border-t border-[#2E2E34] bg-[#141417] p-4">
            {selectedFinding ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {selectedFinding.category === "security" ? (
                      <ShieldAlert className="h-4 w-4 text-[#EF4444]" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                    )}
                    <h2 className="font-display text-sm font-semibold text-[#F4F4F5]">
                      {selectedFinding.title}
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] text-[#A1A1AA]">
                    {selectedFinding.ruleId}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#D4D4D8]">
                  {selectedFinding.message}
                </p>

                {/* Side-by-side conflicting line cards */}
                <div
                  className={`grid gap-2.5 ${
                    selectedFinding.locations.length >= 2
                      ? "grid-cols-1 md:grid-cols-2"
                      : "grid-cols-1"
                  }`}
                >
                  {selectedFinding.locations.map((loc, idx) => (
                    <div
                      key={`${loc.file}-${loc.line}-${idx}`}
                      className="rounded-md border border-[#2E2E34] bg-[#101012] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#38BDF8]">
                        <button
                          type="button"
                          onClick={() => setActiveFilePath(loc.file)}
                          className="truncate text-left hover:underline cursor-pointer"
                        >
                          {loc.file}:{loc.line}
                        </button>
                      </div>
                      <pre className="mt-1.5 whitespace-pre-wrap break-all font-mono text-xs text-[#F4F4F5]">
                        {loc.snippet}
                      </pre>
                    </div>
                  ))}
                </div>

                {/* Escaped Unicode / Decoded Base64 static preview */}
                {selectedFinding.metadata?.unicodeBadges &&
                  selectedFinding.metadata.unicodeBadges.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-[#A1A1AA]">
                        Detected code points:
                      </span>
                      {selectedFinding.metadata.unicodeBadges.map((b) => (
                        <span
                          key={b}
                          className="rf-badge border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#FCA5A5]"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  )}

                {selectedFinding.metadata?.decodedPreview && (
                  <div className="rounded-md border border-[#EF4444]/40 bg-[#1B1214] p-2.5">
                    <div className="text-[11px] font-medium text-[#FCA5A5]">
                      Decoded Base64 preview (static memory inspection, never executed)
                    </div>
                    <pre className="mt-1 whitespace-pre-wrap break-all font-mono text-xs text-[#F4F4F5]">
                      {selectedFinding.metadata.decodedPreview}
                    </pre>
                  </div>
                )}

                <div className="rounded-md border border-[#2E2E34] bg-[#18181B] px-3 py-2 text-xs text-[#D4D4D8]">
                  <span className="font-semibold text-[#F59E0B]">Fix: </span>
                  {selectedFinding.recommendation}
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#A1A1AA]">
                Select a finding to inspect conflicting lines or escaped security payloads.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Add File Modal */}
      {showNewFileModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowNewFileModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-file-dialog-title"
            className="w-full max-w-md rounded-lg border border-[#2E2E34] bg-[#18181B] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2
                id="new-file-dialog-title"
                className="flex items-center gap-2 font-display text-base font-semibold text-[#F4F4F5]"
              >
                <FilePlus2 className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                Add Rule File
              </h2>
              <button
                type="button"
                onClick={() => setShowNewFileModal(false)}
                className="rf-btn rf-btn-ghost p-1"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleAddFileSubmit} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="new-file-path"
                  className="block text-xs font-medium text-[#A1A1AA]"
                >
                  Repository-relative path
                </label>
                <input
                  id="new-file-path"
                  type="text"
                  value={newFilePath}
                  onChange={(e) => setNewFilePath(e.target.value)}
                  placeholder="packages/web/CLAUDE.md"
                  className="mt-1.5 w-full rounded-md border border-[#2E2E34] bg-[#101012] px-3 py-2 font-mono text-sm text-[#F4F4F5] focus:border-[#F59E0B] focus:outline-none"
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className="rf-btn rf-btn-secondary"
                  onClick={() => setShowNewFileModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="rf-btn rf-btn-primary">
                  Create File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
