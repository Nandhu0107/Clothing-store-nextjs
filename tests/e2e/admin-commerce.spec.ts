import { expect, test } from "@playwright/test";
import { signInAdmin } from "./helpers";

test("an admin creates, switches off and deletes a coupon", async ({ page }) => {
  const code = `E2E${Date.now().toString(36).toUpperCase()}`;
  await signInAdmin(page, "/admin/coupons/new");
  await expect(page.getByRole("heading", { name: "New coupon" })).toBeVisible();

  await page.getByLabel("Code").fill(code.toLowerCase());
  await page.getByLabel("Discount type").selectOption("FLAT");
  await page.getByLabel("Value").fill("150");
  await page.getByLabel("Minimum order (₹)").fill("999");
  await page.getByRole("button", { name: "Create coupon" }).click();

  await expect(page).toHaveURL(/\/admin\/coupons$/);
  const row = page.getByRole("row", { name: new RegExp(code) });
  await expect(row).toContainText("₹150");
  await expect(row).toContainText("Active");

  await row.getByRole("link", { name: code }).click();
  await expect(page.getByRole("heading", { name: code })).toBeVisible();
  await page.getByLabel("Active").uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/admin\/coupons$/);
  await expect(page.getByRole("row", { name: new RegExp(code) })).toContainText("Off");

  await page.getByRole("link", { name: code }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/admin\/coupons$/);
  // Wait for the list itself (not its loading skeleton) before checking absence.
  await expect(page.getByRole("link", { name: "WELCOME10" })).toBeVisible();
  await expect(page.getByRole("link", { name: code })).toHaveCount(0);
});

test("a coupon code can't be used twice", async ({ page }) => {
  await signInAdmin(page, "/admin/coupons/new");
  await page.getByLabel("Code").fill("WELCOME10");
  await page.getByLabel("Value").fill("5");
  await page.getByRole("button", { name: "Create coupon" }).click();
  await expect(page.getByText("This code is already used")).toBeVisible();
});

test("an admin changes the COD fee", async ({ page }) => {
  await signInAdmin(page, "/admin/settings");
  const fee = page.getByLabel("COD fee (₹)");
  await expect(fee).toHaveValue("0");
  try {
    await fee.fill("25");
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved.")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("COD fee (₹)")).toHaveValue("25");
  } finally {
    await page.getByLabel("COD fee (₹)").fill("0");
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved.")).toBeVisible();
  }
});
