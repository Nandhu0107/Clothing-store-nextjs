import { randomUUID } from "node:crypto";
import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const PRODUCT_SLUG = "classic-crew-neck-t-shirt";
export const PRODUCT_NAME = "Classic Crew Neck T-Shirt";

/** Creates a fresh customer account through the auth API. */
export async function createCustomer(request: APIRequestContext, baseURL: string) {
  const email = `e2e-${randomUUID()}@example.test`;
  const password = `Pw-${randomUUID()}`;
  const response = await request.post("/api/auth/sign-up/email", {
    data: { name: "E2E Shopper", email, password },
    headers: { origin: baseURL },
  });
  expect(response.ok(), await response.text()).toBe(true);
  // Sign-up also signed this API context in; the browser page stays signed out.
  return { email, password };
}

export async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Opens the product page and picks the first size that's in stock. */
export async function openProductAndPickSize(page: Page, slug = PRODUCT_SLUG) {
  await page.goto(`/p/${slug}`);
  const size = page.locator('button[aria-label^="Size "]:not([disabled])').first();
  await size.click();
  await expect(size).toHaveAttribute("aria-pressed", "true");
}

export async function addToBag(page: Page, slug = PRODUCT_SLUG) {
  await openProductAndPickSize(page, slug);
  await page.getByRole("button", { name: "Add to bag" }).click();
  await expect(page.getByRole("dialog", { name: /Your bag/ })).toBeVisible();
}

/** A new customer, signed in in this page. */
export async function signInNewCustomer(page: Page, request: APIRequestContext, baseURL: string) {
  const customer = await createCustomer(request, baseURL);
  await page.goto("/login?next=/");
  await signIn(page, customer.email, customer.password);
  // Not a regex on "/": the login URL itself ends in "next=/".
  await page.waitForURL((url) => url.pathname === "/" && url.search === "");
  return customer;
}

/** Fills the delivery address form on the checkout page. */
export async function fillAddress(page: Page, pincode = "560001") {
  await page.getByLabel("Full name").fill("Asha Verma");
  await page.getByLabel("Mobile number").fill("98765 43210");
  await page.getByLabel("House number, building and street").fill("12, MG Road");
  await page.getByLabel("City").fill("Bengaluru");
  await page.getByLabel("PIN code").fill(pincode);
  await page.getByLabel("State").selectOption("Karnataka");
  await page.getByRole("button", { name: "Save and deliver here" }).click();
  await expect(page.getByRole("radio", { name: /Asha Verma/ })).toBeChecked();
}

/** Adds the test product to the bag and opens checkout with a new address. */
export async function toCheckout(page: Page, pincode = "560001") {
  await addToBag(page);
  await page.keyboard.press("Escape");
  await page.goto("/cart");
  await page.getByRole("link", { name: "Check out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  await fillAddress(page, pincode);
}

export async function signInAdmin(page: Page, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await signIn(page, process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!);
}
