export type Condition = "baseline" | "treatment";

export interface TaskSpec {
  id: string;
  title: string;
  category: string;
  testFile: string;
  prompt: string;
}

export interface GeneratedFile {
  path: string;
  content: string;
}

export interface UsageMetadataRecord {
  promptTokenCount: number;
  candidatesTokenCount: number;
  totalTokenCount: number;
  cachedContentTokenCount: number;
  /** Thinking tokens (billed as output and counted against maxOutputTokens). Absent in older logs. */
  thoughtsTokenCount?: number;
}

export interface TestExecutionResult {
  passed: boolean;
  exitCode: number;
  numPassedTests: number;
  numFailedTests: number;
  durationMs: number;
  errorSummary?: string;
}

export interface RunRecord {
  schemaVersion: 1;
  runIndex: number;
  condition: Condition;
  taskId: string;
  model: string;
  temperature: number;
  /** Generation settings held fixed across conditions. Absent in older logs. */
  maxOutputTokens?: number;
  thinkingLevel?: string | null;
  /** Candidate finish reason, e.g. STOP or MAX_TOKENS (truncated). Absent in older logs. */
  finishReason?: string;
  agentsMdIncluded: boolean;
  agentsMdSha256: string | null;
  systemInstruction: string;
  prompt: string;
  rawResponseText: string;
  usageMetadata: UsageMetadataRecord;
  generatedFiles: GeneratedFile[];
  parseError?: string;
  testResult: TestExecutionResult;
  recordedAt: string;
}

export interface SpreadStats {
  min: number;
  q1: number;
  median: number;
  q3: number;
  iqr: number;
  max: number;
  mean: number;
}

export interface RunAggregate {
  runIndex: number;
  condition: Condition;
  passedTasks: number;
  totalTasks: number;
  passRatePct: number;
  meanInputTokens: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalThoughtsTokens: number;
  /** Responses that stopped with finishReason MAX_TOKENS (output cut off, graded as a failure). */
  truncatedResponses: number;
}

export interface SummaryReport {
  generatedAt: string;
  mode: "live" | "replay";
  model: string;
  runsCount: number;
  tasksCount: number;
  baseline: {
    runs: RunAggregate[];
    passRatePct: SpreadStats;
    inputTokensPerTask: SpreadStats;
  };
  treatment: {
    runs: RunAggregate[];
    passRatePct: SpreadStats;
    inputTokensPerTask: SpreadStats;
  };
  delta: {
    medianPassRatePctPoints: number;
    medianExtraInputTokensPerTask: number;
  };
  perTask: Array<{
    taskId: string;
    title: string;
    baselinePasses: number;
    treatmentPasses: number;
    baselineMedianInputTokens: number;
    treatmentMedianInputTokens: number;
    baselineTruncated: number;
    treatmentTruncated: number;
  }>;
}

