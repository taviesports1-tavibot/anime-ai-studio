import type { GeneratedScript, Idea, ProjectBrief } from "@/lib/domain/project";

export type CostEstimate = {
  currency: "USD";
  amount: number | null;
  isEstimate: boolean;
  basis: string;
};

export interface LLMProvider {
  readonly name: string;
  generateIdeas(brief: ProjectBrief): Promise<Idea[]>;
  generateScript(brief: ProjectBrief, idea: Idea): Promise<GeneratedScript>;
  rewriteScript(text: string, instruction: string): Promise<GeneratedScript>;
}

export type VoiceRequest = {
  text: string;
  voiceId: string;
  style: string;
  speed: number;
  stability: number;
};

export interface TTSProvider {
  readonly name: string;
  estimate(request: VoiceRequest): Promise<CostEstimate>;
  synthesize(request: VoiceRequest, idempotencyKey: string): Promise<{ audio: Uint8Array; mimeType: string; actualCost: CostEstimate }>;
}

export interface ImageProvider {
  readonly name: string;
  generate(prompt: string, idempotencyKey: string): Promise<{ bytes: Uint8Array; mimeType: string; cost: CostEstimate }>;
}

export interface StorageProvider {
  createSignedUpload(bucket: string, path: string): Promise<{ token: string; path: string }>;
  createSignedDownload(bucket: string, path: string, expiresInSeconds: number): Promise<string>;
}

export interface RenderProvider {
  enqueue(projectId: string, idempotencyKey: string): Promise<{ jobId: string }>;
  cancel(jobId: string): Promise<void>;
}

export interface PublishingProvider {
  readonly platform: "youtube" | "tiktok" | "instagram";
  publish(jobId: string, confirmationToken: string, idempotencyKey: string): Promise<{ externalId: string }>;
}

export interface ModerationProvider {
  checkText(text: string): Promise<{ allowed: boolean; categories: string[] }>;
}

export interface CostEstimator {
  estimate(operation: string, units: number, provider: string): Promise<CostEstimate>;
}
