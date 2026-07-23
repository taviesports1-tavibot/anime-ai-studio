import type {
  GeneratedMetadata,
  GeneratedScript,
  Idea,
  ProjectBrief,
} from "@/lib/domain/project";

export type CostEstimate = {
  currency: "USD";
  amount: number | null;
  isEstimate: boolean;
  basis: string;
};

export type ProviderUsage = {
  inputUnits: number | null;
  outputUnits: number | null;
  actualCostUsd: number | null;
  providerRequestId: string | null;
  model: string;
};

export type ProviderResult<T> = {
  data: T;
  usage: ProviderUsage;
};

export interface LLMProvider {
  readonly name: string;
  generateIdeas(
    brief: ProjectBrief,
    idempotencyKey: string,
  ): Promise<ProviderResult<Idea[]>>;
  generateScript(
    brief: ProjectBrief,
    idea: Idea,
    idempotencyKey: string,
  ): Promise<ProviderResult<GeneratedScript>>;
  rewriteScript(
    text: string,
    instruction: string,
    idempotencyKey: string,
  ): Promise<ProviderResult<GeneratedScript>>;
  generateMetadata(
    brief: ProjectBrief,
    script: GeneratedScript,
    idempotencyKey: string,
  ): Promise<ProviderResult<GeneratedMetadata>>;
}

export type VoiceRequest = {
  text: string;
  voiceId: string;
  style: string;
  speed: number;
  stability: number;
  similarityBoost: number;
};

export type TTSResult = {
  audio: Uint8Array;
  mimeType: "audio/mpeg";
  durationSeconds: number;
  characterCount: number;
  providerRequestId: string | null;
  actualCost: CostEstimate;
};

export interface TTSProvider {
  readonly name: string;
  estimate(request: VoiceRequest): Promise<CostEstimate>;
  synthesize(request: VoiceRequest, idempotencyKey: string): Promise<TTSResult>;
}

export interface ImageProvider {
  readonly name: string;
  generate(
    prompt: string,
    idempotencyKey: string,
  ): Promise<{ bytes: Uint8Array; mimeType: string; cost: CostEstimate }>;
}

export interface StorageProvider {
  createSignedUpload(
    bucket: string,
    path: string,
  ): Promise<{ token: string; path: string }>;
  createSignedDownload(
    bucket: string,
    path: string,
    expiresInSeconds: number,
  ): Promise<string>;
}

export interface RenderProvider {
  enqueue(
    projectId: string,
    idempotencyKey: string,
  ): Promise<{ jobId: string }>;
  cancel(jobId: string): Promise<void>;
}

export interface PublishingProvider {
  readonly platform: "youtube" | "tiktok" | "instagram";
  publish(
    jobId: string,
    confirmationToken: string,
    idempotencyKey: string,
  ): Promise<{ externalId: string }>;
}

export interface ModerationProvider {
  checkText(text: string): Promise<{ allowed: boolean; categories: string[] }>;
}

export interface CostEstimator {
  estimate(
    operation: string,
    units: number,
    provider: string,
  ): Promise<CostEstimate>;
}
