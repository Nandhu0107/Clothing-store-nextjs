import { expect, test } from "@playwright/test";
import { addToBag, createCustomer, PRODUCT_NAME, signIn } from "./helpers";

test("a guest adds an item and sees it in the bag panel and header", async ({ page }) => {
  await addToBag(page);

  const panel = page.getByRole("dialog", { name: /Your bag/ });
  await expect(panel).toContainText(PRODUCT_NAME);
  await expect(panel).toContainText("Subtotal");

  // The open panel is modal and hides the page behind it; close it first.
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page.getByRole("link", { name: "Bag, 1 item" })).toBeVisible();
});

test("the bag page changes quantity and removes an item", async ({ page }) => {
  await addToBag(page);
  await page.goto("/cart");

  await expect(page.getByRole("heading", { name: "Your bag" })).toBeVisible();
  const quantity = page.getByLabel(`Quantity of ${PRODUCT_NAME}`, { exact: true });
  await expect(quantity).toHaveText("1");

  await page.getByRole("button", { name: `Increase quantity of ${PRODUCT_NAME}` }).click();
  await expect(quantity).toHaveText("2");
  await expect(page.getByRole("link", { name: "Bag, 2 items" })).toBeVisible();

  await page.getByRole("button", { name: `Remove ${PRODUCT_NAME}` }).click();
  await expect(page.getByText("Your bag is empty")).toBeVisible();
});

test("a guest's bag is kept after signing in", async ({ page, context, request, baseURL }) => {
  const customer = await createCustomer(request, baseURL!);
  await addToBag(page);
  const guestCookie = async () =>
    (await context.cookies()).find((cookie) => cookie.name === "cart_token");
  expect(await guestCookie()).toBeDefined();

  await page.goto("/login?next=/cart");
  await signIn(page, customer.email, customer.password);

  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByLabel(`Quantity of ${PRODUCT_NAME}`, { exact: true })).toHaveText("1");
  // The guest bag now belongs to the account, so its cookie is gone.
  expect(await guestCookie()).toBeUndefined();
});

test("checkout asks a signed-out shopper to sign in", async ({ page }) => {
  await addToBag(page);
  await page.goto("/cart");
  await expect(page.getByRole("link", { name: "Sign in to check out" })).toHaveAttribute(
    "href",
    "/login?next=%2Fcart",
  );
});
