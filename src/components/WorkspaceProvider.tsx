"use client";

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  auditBundle,
  BUNDLE_LIMITS,
  RULE_PRESETS,
  serializeAgentSpec,
  synthesizeAgentSpec,
  type AuditReport,
  type RuleFileInput,
} from "@/core";

const STORAGE_KEY = "ruleforge_workspace_v1";

interface WorkspaceContextValue {
  presetId: string;
  files: RuleFileInput[];
  activeFilePath: string;
  report: AuditReport;
  agentSpecYaml: string;
  uploadError: string | null;
  setActiveFilePath: (path: string) => void;
  selectPreset: (id: string) => void;
  updateFileContent: (path: string, content: string) => void;
  addFile: (path: string, content?: string) => void;
  removeFile: (path: string) => void;
  importFiles: (incoming: RuleFileInput[]) => void;
  setAgentSpecYaml: (yamlText: string) => void;
  synthesizeSpecFromAudit: () => void;
  clearUploadError: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const defaultPreset = RULE_PRESETS[0];
  const [presetId, setPresetId] = useState<string>(defaultPreset.id);
  const [files, setFiles] = useState<RuleFileInput[]>(defaultPreset.files);
  const [activeFilePath, setActiveFilePath] = useState<string>(
    defaultPreset.files[0]?.path ?? "AGENTS.md"
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [agentSpecYaml, setAgentSpecYaml] = useState<string>(() => {
    const initialReport = auditBundle(defaultPreset.files);
    return serializeAgentSpec(synthesizeAgentSpec(initialReport, "monorepo-workspace"));
  });

  const hasHydratedRef = useRef(false);

  // Restore saved workspace draft from localStorage if present
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as {
        presetId?: string;
        files?: RuleFileInput[];
        agentSpecYaml?: string;
      };
      if (Array.isArray(parsed.files) && parsed.files.length > 0) {
        setFiles(parsed.files.slice(0, BUNDLE_LIMITS.maxFiles));
        setActiveFilePath(parsed.files[0].path);
        if (parsed.presetId) setPresetId(parsed.presetId);
        if (typeof parsed.agentSpecYaml === "string" && parsed.agentSpecYaml.trim()) {
          setAgentSpecYaml(parsed.agentSpecYaml);
        }
      }
    } catch {
      // Ignore corrupt localStorage entry
    } finally {
      hasHydratedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hasHydratedRef.current) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ presetId, files, agentSpecYaml })
      );
    } catch {
      // Storage quota exceeded; fail silently
    }
  }, [presetId, files, agentSpecYaml]);

  const report = useMemo(() => auditBundle(files), [files]);

  const selectPreset = (id: string) => {
    const found = RULE_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(found.id);
    setFiles(found.files.map((f) => ({ ...f })));
    setActiveFilePath(found.files[0]?.path ?? "AGENTS.md");
    setUploadError(null);
    const nextReport = auditBundle(found.files);
    setAgentSpecYaml(serializeAgentSpec(synthesizeAgentSpec(nextReport, found.id)));
  };

  const updateFileContent = (path: string, content: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.path === path ? { ...f, content } : f))
    );
  };

  const addFile = (path: string, content = "# New Rule File\n- Always keep diffs minimal.\n") => {
    const cleanPath = path.trim().replace(/\\/g, "/");
    if (!cleanPath) return;
    if (files.some((f) => f.path === cleanPath)) {
      setActiveFilePath(cleanPath);
      return;
    }
    if (files.length >= BUNDLE_LIMITS.maxFiles) {
      setUploadError(`Bundle limit reached (max ${BUNDLE_LIMITS.maxFiles} files).`);
      return;
    }
    setUploadError(null);
    setFiles((prev) => [...prev, { path: cleanPath, content }]);
    setActiveFilePath(cleanPath);
  };

  const removeFile = (path: string) => {
    setFiles((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((f) => f.path !== path);
      if (activeFilePath === path && next[0]) {
        setActiveFilePath(next[0].path);
      }
      return next;
    });
  };

  const importFiles = (incoming: RuleFileInput[]) => {
    if (incoming.length === 0) return;
    const valid: RuleFileInput[] = [];
    let skipped = 0;

    for (const file of incoming) {
      const bytes = new TextEncoder().encode(file.content).length;
      if (bytes > BUNDLE_LIMITS.maxFileBytes) {
        skipped += 1;
        continue;
      }
      valid.push(file);
    }

    if (valid.length === 0) {
      setUploadError("Uploaded files exceeded the 60 KB per-file safety limit.");
      return;
    }

    setFiles((prev) => {
      const merged = new Map<string, RuleFileInput>();
      for (const f of prev) merged.set(f.path, f);
      for (const f of valid) merged.set(f.path, f);
      return Array.from(merged.values()).slice(0, BUNDLE_LIMITS.maxFiles);
    });
    setActiveFilePath(valid[0].path);
    setPresetId("custom");
    setUploadError(
      skipped > 0
        ? `Imported ${valid.length} file(s); skipped ${skipped} file(s) larger than 60 KB.`
        : null
    );
  };

  const synthesizeSpecFromAudit = () => {
    const fresh = auditBundle(files);
    setAgentSpecYaml(serializeAgentSpec(synthesizeAgentSpec(fresh, presetId === "custom" ? "workspace" : presetId)));
  };

  const value: WorkspaceContextValue = {
    presetId,
    files,
    activeFilePath,
    report,
    agentSpecYaml,
    uploadError,
    setActiveFilePath,
    selectPreset,
    updateFileContent,
    addFile,
    removeFile,
    importFiles,
    setAgentSpecYaml,
    synthesizeSpecFromAudit,
    clearUploadError: () => setUploadError(null),
  };

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
