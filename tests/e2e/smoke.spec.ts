import { expect, test } from "@playwright/test";

test("dashboard и мастер доступны", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Создайте первый ролик" })).toBeVisible();
  await page.getByRole("link", { name: /Создать ролик/ }).first().click();
  await expect(page.getByRole("heading", { name: "Тема" })).toBeVisible();
  await expect(page.getByLabel("Название аниме")).toBeVisible();
});

test("мобильная навигация не создаёт горизонтальный скролл", async ({ page }) => {
  await page.goto("/");
  const sizes = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(sizes.scroll).toBeLessThanOrEqual(sizes.client);
  await expect(page.getByRole("navigation", { name: "Мобильная навигация" })).toBeVisible();
});
