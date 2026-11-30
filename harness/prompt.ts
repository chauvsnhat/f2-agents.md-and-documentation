import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { TaskSpec } from "./types.ts";

export const SYSTEM_INSTRUCTION = [
  "You are a senior TypeScript web developer working in a single-turn coding benchmark.",
  "Return ONLY valid JSON matching the schema: { files: Array<{ path: string, content: string }> }.",
  "Every file path must be relative to the repository root (starting with `src/`), and every file content must be the complete file text (no diffs or placeholders).",
  "Follow all conventions visible in the provided repository context.",
].join(" ");

function walkSortedFiles(rootDir: string, currentDir: string = rootDir): string[] {
  const entries = readdirSync(currentDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(currentDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkSortedFiles(rootDir, full));
    } else if (entry.isFile()) {
      files.push(relative(rootDir, full).replace(/\\/g, "/"));
    }
  }
  return files;
}

export interface BuiltPrompt {
  systemInstruction: string;
  prompt: string;
  agentsMdIncluded: boolean;
  agentsMdSha256: string | null;
}

export function buildTaskPrompt(
  appDir: string,
  task: TaskSpec,
  includeAgentsMd: boolean
): BuiltPrompt {
  const srcDir = join(appDir, "src");
  const srcFiles = walkSortedFiles(srcDir).map((f) => `src/${f}`);
  const treeLines = ["package.json", "tsconfig.json", ...srcFiles];

  const sections: string[] = [];

  if (includeAgentsMd) {
    const agentsPath = join(appDir, "AGENTS.md");
    const agentsContent = readFileSync(agentsPath, "utf8");
    const sha256 = createHash("sha256").update(agentsContent).digest("hex");
    sections.push(`## Repository AGENTS.md\n\`\`\`markdown\n${agentsContent.trimEnd()}\n\`\`\``);
    var agentsSha: string | null = sha256;
  } else {
    var agentsSha: string | null = null;
  }

  sections.push(`## Repository File Tree\n\`\`\`\n${treeLines.join("\n")}\n\`\`\``);

  const fileBlocks = srcFiles.map((relPath) => {
    const content = readFileSync(join(appDir, relPath), "utf8");
    return `### ${relPath}\n\`\`\`ts\n${content.trimEnd()}\n\`\`\``;
  });
  sections.push(`## Source Files\n${fileBlocks.join("\n\n")}`);

  sections.push(`## Coding Task (${task.id}: ${task.title})\n${task.prompt}`);

  return {
    systemInstruction: SYSTEM_INSTRUCTION,
    prompt: sections.join("\n\n"),
    agentsMdIncluded: includeAgentsMd,
    agentsMdSha256: agentsSha,
  };
}

