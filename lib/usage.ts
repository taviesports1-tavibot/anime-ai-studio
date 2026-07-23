import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProviderUsage } from "@/lib/providers/contracts";

export async function recordApiUsage(input: {
  client: SupabaseClient;
  ownerId: string;
  projectId: string | null;
  operation: string;
  provider: string;
  idempotencyKey: string;
  usage: ProviderUsage;
  status: "succeeded" | "failed";
}) {
  const { error } = await input.client.from("api_usage").upsert(
    {
      owner_id: input.ownerId,
      project_id: input.projectId,
      operation: input.operation,
      provider: input.provider,
      model: input.usage.model,
      input_units: input.usage.inputUnits,
      output_units: input.usage.outputUnits,
      actual_cost_usd: input.usage.actualCostUsd,
      estimated_cost_usd: null,
      provider_request_id: input.usage.providerRequestId,
      idempotency_key: input.idempotencyKey,
      status: input.status,
    },
    { onConflict: "owner_id,provider,idempotency_key" },
  );
  if (error) throw error;
}
