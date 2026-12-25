import { expect, test } from "@playwright/test";

test("home page introduces both workspaces", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/AI Organiser/);
  await expect(page.getByRole("heading", { name: "School" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Work" })).toBeVisible();
  await expect(page.getByText("School + Work + You")).toBeVisible();
});
