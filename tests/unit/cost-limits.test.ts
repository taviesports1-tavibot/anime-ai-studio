import { describe, expect, it } from "vitest";
import { evaluateCostLimits } from "@/lib/cost-limits";

const base = {
  dailyUsedUsd: 0,
  monthlyUsedUsd: 0,
  projectUsedUsd: 0,
  dailyLimitUsd: 5,
  monthlyLimitUsd: 40,
  projectLimitUsd: 10,
  warningPercent: 80,
};

describe("cost limits", () => {
  it("предупреждает при достижении 80 процентов", () => {
    expect(evaluateCostLimits({ ...base, dailyUsedUsd: 4 }).warning).toBe(true);
  });

  it("блокирует платную операцию при достижении 100 процентов", () => {
    expect(() => evaluateCostLimits({ ...base, monthlyUsedUsd: 40 })).toThrow(
      "Месячный лимит",
    );
  });

  it("не выдумывает лимит для null", () => {
    expect(
      evaluateCostLimits({
        ...base,
        dailyUsedUsd: 1_000,
        dailyLimitUsd: null,
      }).warning,
    ).toBe(false);
  });
});
