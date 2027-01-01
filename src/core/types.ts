export type RuleFormat =
  | "agents_md"
  | "claude_md"
  | "cursor_mdc"
  | "copilot_md"
  | "skill_md"
  | "agentspec_yaml"
  | "unknown";

export type Polarity = 1 | -1;

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type MutexCategory =
  | "package_manager"
  | "test_runner"
  | "formatter"
  | "indent"
  | "python_pkg"
  | "state_mgr"
  | "router";

export interface RuleFileInput {
  path: string;
  content: string;
}

export interface RuleIR {
  id: string;
  file: string;
  format: RuleFormat;
  line: number;
  scopeGlob: string;
  domain: string;
  mutexCategory: MutexCategory | null;
  polarity: Polarity;
  entity: string;
  rawText: string;
  estTokens: number;
  alwaysOn: boolean;
}

export interface SkillDoc {
  id: string;
  name: string;
  file: string;
  description: string;
  negativeTriggers: string[];
  body: string;
  estTokens: number;
  tokens: string[];
}

export interface ParsedFile {
  path: string;
  format: RuleFormat;
  frontmatter: Record<string, unknown>;
  body: string;
  bodyStartLine: number;
  scopeGlobs: string[];
  alwaysOn: boolean;
  rules: RuleIR[];
  skill: SkillDoc | null;
  estTokens: number;
  parseWarnings: string[];
}

export type FindingCategory =
  | "contradiction"
  | "security"
  | "token_bloat"
  | "skill_collision"
  | "parse";

export interface FindingLocation {
  file: string;
  line: number;
  endLine?: number;
  snippet: string;
}

export interface Finding {
  id: string;
  ruleId: string;
  category: FindingCategory;
  severity: Severity;
  title: string;
  message: string;
  recommendation: string;
  locations: FindingLocation[];
  metadata?: {
    escapedPreview?: string;
    decodedPreview?: string;
    unicodeBadges?: string[];
    overlapScore?: number;
    category?: string;
    pair?: [string, string];
    tokenCount?: number;
  };
}

export interface SkillCollision {
  skillA: string;
  skillB: string;
  fileA: string;
  fileB: string;
  score: number;
  bm25Score: number;
  jaccardScore: number;
  sharedTerms: string[];
  suggestedNegativeA: string;
  suggestedNegativeB: string;
}

export interface SkillMatrixResult {
  skills: SkillDoc[];
  matrix: number[][];
  collisions: SkillCollision[];
}

export interface SkillRouteResult {
  query: string;
  matches: Array<{
    skill: SkillDoc;
    rawScore: number;
    probability: number;
    matchedTerms: string[];
  }>;
  ambiguous: boolean;
  warning: string | null;
}

export interface BloatSection {
  file: string;
  heading: string;
  startLine: number;
  estTokens: number;
  suggestion: string;
}

export interface TokenProfile {
  totalTokens: number;
  alwaysOnTokens: number;
  lazyTokens: number;
  onDemandSkillTokens: number;
  estimatedSavingsTokens: number;
  estimatedSavingsPct: number;
  byFile: Array<{
    file: string;
    format: RuleFormat;
    tokens: number;
    alwaysOn: boolean;
  }>;
  bloatSections: BloatSection[];
}

export interface AuditReport {
  files: ParsedFile[];
  rules: RuleIR[];
  findings: Finding[];
  conflicts: Finding[];
  securityFindings: Finding[];
  tokenProfile: TokenProfile;
  skillMatrix: SkillMatrixResult;
  healthScore: number;
  counts: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    conflicts: number;
    security: number;
    skillCollisions: number;
  };
  bundleStats: {
    fileCount: number;
    totalBytes: number;
    truncated: boolean;
  };
  durationMs: number;
}

export interface AgentSpecRule {
  scope: string;
  category?: string;
  enforce?: "always" | "never";
  statement: string;
}

export interface AgentSpecSkill {
  name: string;
  description: string;
  negativeTriggers?: string[];
  instructions: string[];
}

export interface AgentSpec {
  version: "1";
  project: string;
  summary: string;
  defaults: {
    packageManager?: string;
    testRunner?: string;
    formatter?: string;
    indent?: string;
    pythonPkg?: string;
    stateMgr?: string;
    router?: string;
  };
  rules: AgentSpecRule[];
  skills: AgentSpecSkill[];
}

export interface CompiledTargetFile {
  target:
    | "agents_md"
    | "claude_md"
    | "cursor_mdc"
    | "copilot_md"
    | "skill_md";
  path: string;
  content: string;
  estTokens: number;
}

export interface SarifReport {
  $schema: string;
  version: "2.1.0";
  runs: Array<{
    tool: {
      driver: {
        name: string;
        version: string;
        informationUri: string;
        rules: Array<{
          id: string;
          name: string;
          shortDescription: { text: string };
          fullDescription: { text: string };
          defaultConfiguration: { level: "error" | "warning" | "note" };
        }>;
      };
    };
    results: Array<{
      ruleId: string;
      level: "error" | "warning" | "note";
      message: { text: string };
      locations: Array<{
        physicalLocation: {
          artifactLocation: { uri: string };
          region: { startLine: number; endLine?: number };
        };
      }>;
      relatedLocations?: Array<{
        id: number;
        physicalLocation: {
          artifactLocation: { uri: string };
          region: { startLine: number };
        };
        message: { text: string };
      }>;
    }>;
  }>;
}

export const BUNDLE_LIMITS = {
  maxFiles: 25,
  maxFileBytes: 60 * 1024,
  maxTotalBytes: 500 * 1024,
  bloatWarnTokens: 2500,
  bloatHighTokens: 5000,
  skillCollisionThreshold: 0.65,
} as const;
