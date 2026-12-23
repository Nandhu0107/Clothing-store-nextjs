import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// Covers the Phase 2 product editor end to end: generate variants, publish,
// see it in the store, delete it.
test("an admin creates a product with the variant generator", async ({ page }) => {
  const email = process.env.SEED_ADMIN_EMAIL!;
  const password = process.env.SEED_ADMIN_PASSWORD!;
  const name = `E2E Linen Shirt ${Date.now()}`;

  await page.goto("/login?next=/admin/products/new");
  await signIn(page, email, password);
  await expect(page.getByRole("heading", { name: "New product" })).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Sizes").fill("M, L");
  await page.getByLabel("Colour 1 name").fill("Navy");
  await page.getByLabel("Price (₹)").fill("999");
  await page.getByLabel("MRP (₹)").fill("1499");
  await page.getByLabel("Opening stock").fill("5");
  await page.getByRole("button", { name: "Create variants" }).click();
  await expect(page.getByRole("rowheader", { name: "Navy / M" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Navy / L" })).toBeVisible();

  await page.getByLabel("Status").selectOption("ACTIVE");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page).toHaveURL(/\/admin\/products\/[a-z0-9]{20,}$/);
  const slug = await page.getByLabel("URL").inputValue();

  await page.goto(`/p/${slug}`);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("button", { name: "Size M" })).toBeEnabled();

  await page.goBack();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/admin\/products$/);
  // Role locators ignore hidden elements: Next.js keeps the previous page
  // (the editor, whose heading has the name) in the DOM, hidden, for "back".
  // Wait for the list itself (not its loading skeleton) before checking absence.
  await expect(page.getByRole("link", { name: "Classic Crew Neck T-Shirt" })).toBeVisible();
  await expect(page.getByRole("link", { name })).toHaveCount(0);
});
