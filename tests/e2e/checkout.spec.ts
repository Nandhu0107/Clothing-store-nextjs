import { expect, test, type Page } from "@playwright/test";
import { signInNewCustomer, toCheckout } from "./helpers";

// Runs with PAYMENT_GATEWAY=fake: a test payment window stands in for Razorpay.

const orderConfirmed = async (page: Page) => {
  await expect(page).toHaveURL(/\/order\/[a-z0-9]+$/);
  await expect(page.getByRole("heading", { name: "Thank you for your order" })).toBeVisible();
  await expect(page.getByText(/Order #1\d{4}/)).toBeVisible();
  // The bag is empty now.
  await expect(page.getByRole("link", { name: "Bag", exact: true })).toBeVisible();
};

test("pays online and lands on the confirmation", async ({ page, request, baseURL }) => {
  await signInNewCustomer(page, request, baseURL!);
  await toCheckout(page);

  await page.getByRole("radio", { name: /Pay online/ }).check();
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  const payment = page.getByRole("dialog", { name: "Test payment" });
  await payment.getByRole("button", { name: "Pay successfully" }).click();

  await orderConfirmed(page);
  await expect(page.getByText("Paid online")).toBeVisible();
});

test("places a cash-on-delivery order", async ({ page, request, baseURL }) => {
  await signInNewCustomer(page, request, baseURL!);
  await toCheckout(page);

  await page.getByRole("radio", { name: /Cash on delivery/ }).check();
  await page.getByRole("button", { name: /^Place order/ }).click();

  await orderConfirmed(page);
  await expect(page.getByText(/Pay ₹[\d,.]+ in cash on delivery/)).toBeVisible();
});

test("a coupon lowers the total", async ({ page, request, baseURL }) => {
  await signInNewCustomer(page, request, baseURL!);
  await toCheckout(page);
  await page.getByRole("radio", { name: /Pay online/ }).check();

  const total = page.getByTestId("order-total");
  const before = await total.textContent();
  await page.getByLabel("Coupon code").fill("welcome10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("WELCOME10 applied")).toBeVisible();
  await expect(total).not.toHaveText(before!);

  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.getByRole("dialog", { name: "Test payment" }).getByRole("button", { name: "Pay successfully" }).click();
  await orderConfirmed(page);
  await expect(page.getByText("Coupon WELCOME10")).toBeVisible();
});

test("closing the payment window keeps the bag, and paying again works", async ({ page, request, baseURL }) => {
  await signInNewCustomer(page, request, baseURL!);
  await toCheckout(page);
  await page.getByRole("radio", { name: /Pay online/ }).check();

  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.getByRole("dialog", { name: "Test payment" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Payment cancelled. Your bag is saved.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Bag, 1 item/ })).toBeVisible();

  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.getByRole("dialog", { name: "Test payment" }).getByRole("button", { name: "Fail payment" }).click();
  await expect(page.getByText(/payment failed/i)).toBeVisible();

  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.getByRole("dialog", { name: "Test payment" }).getByRole("button", { name: "Pay successfully" }).click();
  await orderConfirmed(page);
});
