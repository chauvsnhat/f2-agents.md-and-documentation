import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type { GeneratedFile, UsageMetadataRecord } from "./types.ts";

export interface GeminiCallResult {
  rawResponseText: string;
  usageMetadata: UsageMetadataRecord;
  generatedFiles: GeneratedFile[];
  finishReason?: string;
  parseError?: string;
}

export const DEFAULT_MAX_OUTPUT_TOKENS = 16384;

/** Thinking levels accepted by `--thinking-level` (SDK `ThinkingLevel` values). */
export const THINKING_LEVELS = ["MINIMAL", "LOW", "MEDIUM", "HIGH"] as const;
export type ThinkingLevelName = (typeof THINKING_LEVELS)[number];

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    files: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          path: { type: Type.STRING },
          content: { type: Type.STRING },
        },
        required: ["path", "content"],
      },
    },
  },
  required: ["files"],
};

export interface ParsedFilesResult {
  generatedFiles: GeneratedFile[];
  parseError?: string;
}

export function parseGeminiFilesJson(rawResponseText: string): ParsedFilesResult {
  try {
    const parsed = JSON.parse(rawResponseText) as {
      files?: Array<{ path?: unknown; content?: unknown }>;
    };
    if (!Array.isArray(parsed.files)) {
      return {
        generatedFiles: [],
        parseError: "Missing files[] array in JSON response",
      };
    }
    const generatedFiles: GeneratedFile[] = parsed.files
      .filter(
        (f): f is { path: string; content: string } =>
          typeof f?.path === "string" && typeof f?.content === "string"
      )
      .map((f) => ({ path: f.path, content: f.content }));

    return { generatedFiles };
  } catch (parseErr) {
    return {
      generatedFiles: [],
      parseError:
        parseErr instanceof Error ? parseErr.message : String(parseErr),
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callGeminiSingleTurn(params: {
  apiKey: string;
  model: string;
  temperature: number;
  maxOutputTokens: number;
  /** null = model default thinking behaviour. */
  thinkingLevel: ThinkingLevelName | null;
  systemInstruction: string;
  prompt: string;
}): Promise<GeminiCallResult> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });

  let lastErr: unknown;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: params.model,
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          temperature: params.temperature,
          maxOutputTokens: params.maxOutputTokens,
          ...(params.thinkingLevel
            ? {
                thinkingConfig: {
                  thinkingLevel: ThinkingLevel[params.thinkingLevel],
                },
              }
            : {}),
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
        },
      });

      const rawResponseText = response.text ?? "";
      const meta = response.usageMetadata;
      const usageMetadata: UsageMetadataRecord = {
        promptTokenCount: meta?.promptTokenCount ?? 0,
        candidatesTokenCount: meta?.candidatesTokenCount ?? 0,
        totalTokenCount: meta?.totalTokenCount ?? 0,
        cachedContentTokenCount: meta?.cachedContentTokenCount ?? 0,
        thoughtsTokenCount: meta?.thoughtsTokenCount ?? 0,
      };
      const finishReason = response.candidates?.[0]?.finishReason;

      const parsed = parseGeminiFilesJson(rawResponseText);
      return {
        rawResponseText,
        usageMetadata,
        generatedFiles: parsed.generatedFiles,
        ...(finishReason ? { finishReason: String(finishReason) } : {}),
        ...(parsed.parseError ? { parseError: parsed.parseError } : {}),
      };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable =
        msg.includes("429") ||
        msg.includes("503") ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.includes("UNAVAILABLE");
      if (!retryable || attempt === 4) {
        throw err;
      }
      const backoffMs = 2000 * 2 ** (attempt - 1);
      console.warn(
        `[gemini] transient error (attempt ${attempt}/4), retrying in ${backoffMs}ms: ${msg.slice(0, 140)}`
      );
      await sleep(backoffMs);
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

