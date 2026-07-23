import type { SupabaseClient } from "@supabase/supabase-js";

export type CostLimitSnapshot = {
  dailyUsedUsd: number;
  monthlyUsedUsd: number;
  projectUsedUsd: number;
  warning: boolean;
};

export async function assertWithinCostLimits(
  client: SupabaseClient,
  projectId: string | null,
): Promise<CostLimitSnapshot> {
  const { data: limits, error: limitsError } = await client
    .from("cost_limits")
    .select(
      "daily_limit_usd,monthly_limit_usd,project_limit_usd,warning_percent",
    )
    .single();
  if (limitsError || !limits) {
    throw new Error("Сначала настройте лимиты расходов");
  }
  const now = new Date();
  const dayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  const [monthResult, projectResult] = await Promise.all([
    client
      .from("api_usage")
      .select("actual_cost_usd,created_at")
      .gte("created_at", monthStart.toISOString())
      .not("actual_cost_usd", "is", null),
    projectId
      ? client
          .from("api_usage")
          .select("actual_cost_usd")
          .eq("project_id", projectId)
          .not("actual_cost_usd", "is", null)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (monthResult.error || projectResult.error) {
    throw new Error("Не удалось проверить лимиты расходов");
  }
  const monthRows = monthResult.data ?? [];
  const monthlyUsedUsd = sumCosts(monthRows);
  const dailyUsedUsd = sumCosts(
    monthRows.filter((row) => new Date(row.created_at) >= dayStart),
  );
  const projectUsedUsd = sumCosts(projectResult.data ?? []);
  const dailyLimit = nullableNumber(limits.daily_limit_usd);
  const monthlyLimit = nullableNumber(limits.monthly_limit_usd);
  const projectLimit = nullableNumber(limits.project_limit_usd);
  return evaluateCostLimits({
    dailyUsedUsd,
    monthlyUsedUsd,
    projectUsedUsd,
    dailyLimitUsd: dailyLimit,
    monthlyLimitUsd: monthlyLimit,
    projectLimitUsd: projectLimit,
    warningPercent: Number(limits.warning_percent),
  });
}

export function evaluateCostLimits(input: {
  dailyUsedUsd: number;
  monthlyUsedUsd: number;
  projectUsedUsd: number;
  dailyLimitUsd: number | null;
  monthlyLimitUsd: number | null;
  projectLimitUsd: number | null;
  warningPercent: number;
}): CostLimitSnapshot {
  const {
    dailyUsedUsd,
    monthlyUsedUsd,
    projectUsedUsd,
    dailyLimitUsd,
    monthlyLimitUsd,
    projectLimitUsd,
  } = input;
  if (dailyLimitUsd !== null && dailyUsedUsd >= dailyLimitUsd) {
    throw new Error(
      "Дневной лимит расходов достигнут. Платная операция заблокирована.",
    );
  }
  if (monthlyLimitUsd !== null && monthlyUsedUsd >= monthlyLimitUsd) {
    throw new Error(
      "Месячный лимит расходов достигнут. Платная операция заблокирована.",
    );
  }
  if (projectLimitUsd !== null && projectUsedUsd >= projectLimitUsd) {
    throw new Error(
      "Лимит расходов проекта достигнут. Платная операция заблокирована.",
    );
  }
  const warningThreshold = input.warningPercent / 100;
  return {
    dailyUsedUsd,
    monthlyUsedUsd,
    projectUsedUsd,
    warning: [
      ratio(dailyUsedUsd, dailyLimitUsd),
      ratio(monthlyUsedUsd, monthlyLimitUsd),
      ratio(projectUsedUsd, projectLimitUsd),
    ].some((value) => value >= warningThreshold),
  };
}

function sumCosts(rows: Array<{ actual_cost_usd: number | string | null }>) {
  return rows.reduce((sum, row) => sum + Number(row.actual_cost_usd ?? 0), 0);
}

function nullableNumber(value: number | string | null) {
  return value === null ? null : Number(value);
}

function ratio(used: number, limit: number | null) {
  return limit && limit > 0 ? used / limit : 0;
}
