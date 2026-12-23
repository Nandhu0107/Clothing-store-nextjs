import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { PRODUCT_NAME, PRODUCT_SLUG, signInAdmin, signInNewCustomer, toCheckout } from "./helpers";

// Runs with PAYMENT_GATEWAY=fake and SHIPPING_PROVIDER=fake: a test payment
// window and a test courier whose tracking moves one step per refresh.

// First visits to a page compile it in the dev server, which took up to ~30 s.
const firstVisit = expect.configure({ timeout: 60_000 });

const acceptConfirms = (page: Page) => page.on("dialog", (dialog) => dialog.accept());

async function placeOrder(page: Page, method: "COD" | "PREPAID") {
  if (method === "COD") {
    await page.getByRole("radio", { name: /Cash on delivery/ }).check();
    await page.getByRole("button", { name: /^Place order/ }).click();
  } else {
    await page.getByRole("radio", { name: /Pay online/ }).check();
    await page.getByRole("button", { name: /^Pay ₹/ }).click();
    await page.getByRole("dialog", { name: "Test payment" }).getByRole("button", { name: "Pay successfully" }).click();
  }
  await expect(page.getByRole("heading", { name: "Thank you for your order" })).toBeVisible();
  const orderId = new URL(page.url()).pathname.split("/").pop()!;
  await page.getByRole("link", { name: "Track this order" }).click();
  await firstVisit(page).toHaveURL(new RegExp(`/account/orders/${orderId}$`));
  return orderId;
}

test("an order is shipped, tracked, delivered, returned, refunded and reviewed", async ({
  page,
  request,
  baseURL,
  browser,
}) => {
  test.setTimeout(240_000);
  acceptConfirms(page);
  await signInNewCustomer(page, request, baseURL!);
  await toCheckout(page);
  const orderId = await placeOrder(page, "COD");
  await expect(page.getByText("Confirmed (COD)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Return or exchange" })).toHaveCount(0);

  // ── Admin packs and ships it with the test courier ──
  const adminContext = await browser.newContext({ baseURL });
  const admin = await adminContext.newPage();
  acceptConfirms(admin);
  await signInAdmin(admin, `/admin/orders/${orderId}`);
  await firstVisit(admin.getByRole("heading", { name: /^Order #\d+$/ })).toBeVisible();
  await admin.getByRole("button", { name: "Mark as packed" }).click();
  await expect(admin.getByText("Marked as packed.")).toBeVisible();
  await expect(admin.getByRole("button", { name: "Mark as packed" })).toHaveCount(0);
  await admin.getByRole("button", { name: "Ship (test courier)" }).click();
  await expect(admin.getByText(/^Shipped\. Invoice INV\d{4}-\d{6}\.$/)).toBeVisible();

  // ── Tracking moves on each refresh until delivered ──
  const status = admin.getByTestId("shipment-status");
  for (const step of ["PICKED UP", "IN TRANSIT", "OUT FOR DELIVERY", "DELIVERED"]) {
    await admin.getByRole("button", { name: "Refresh tracking" }).click();
    await expect(status).toHaveText(step);
  }
  await expect(admin.getByRole("button", { name: "Refresh tracking" })).toHaveCount(0);
  await admin.getByRole("link", { name: /^Invoice INV/ }).click();
  await firstVisit(admin.getByRole("heading", { name: "Tax invoice" })).toBeVisible();
  // A role query: Next keeps the previous page (which also names the product) hidden in the DOM.
  await expect(admin.getByRole("cell", { name: new RegExp(`^${PRODUCT_NAME} \\(`) })).toBeVisible();

  // ── The customer sees it delivered, opens the invoice, asks for a return ──
  await page.reload();
  await expect(page.getByRole("button", { name: "Return or exchange" })).toBeVisible();
  await page.getByRole("link", { name: "Tax invoice" }).click();
  await firstVisit(page.getByRole("heading", { name: "Tax invoice" })).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: "Return or exchange" }).click();
  const dialog = page.getByRole("dialog", { name: "Return or exchange" });
  await dialog.getByLabel("Reason").selectOption("Size too large");
  await dialog.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Request sent. We'll email you once it's reviewed.")).toBeVisible();
  await expect(page.getByText("Return requested")).toBeVisible();

  // ── Admin approves, receives and refunds it (COD: by UPI, with a reference) ──
  await admin.goto(`/admin/orders/${orderId}`);
  await admin.getByRole("link", { name: new RegExp(`^Return: ${PRODUCT_NAME}`) }).click();
  await firstVisit(admin.getByRole("heading", { name: /^Return for order #\d+$/ })).toBeVisible();
  await admin.getByRole("button", { name: "Approve" }).click();
  await expect(admin.getByText("Approved. Pickup booked.")).toBeVisible();
  await admin.getByRole("button", { name: "Mark as received" }).click();
  await expect(admin.getByText("Received and put back in stock.")).toBeVisible();
  await admin.getByRole("button", { name: /^Refund ₹/ }).click();
  await expect(admin.getByText("Enter the UPI or bank reference of the refund you sent.")).toBeVisible();
  await admin.getByLabel("UPI / bank reference of the refund you sent").fill("UPI-E2E-42");
  await admin.getByRole("button", { name: /^Refund ₹/ }).click();
  await expect(admin.getByText(/^Refund of ₹[\d,.]+ done\.$/)).toBeVisible();
  await expect(admin.getByText("This request is finished.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Refunded", { exact: true })).toBeVisible();
  await expect(page.getByText(/sent \(ref\. UPI-E2E-42\)/)).toBeVisible();

  // ── The customer reviews the product; it shows once approved ──
  const headline = `Lovely fit ${randomUUID().slice(0, 8)}`;
  await page.getByRole("link", { name: "Write a review" }).click();
  await firstVisit(page.getByRole("button", { name: "Submit review" })).toBeVisible();
  await page.getByRole("radio", { name: "5 stars" }).check({ force: true });
  await page.getByLabel("Headline (optional)").fill(headline);
  await page.getByLabel("Your review (optional)").fill("Soft cotton, true to size.");
  await page.getByRole("button", { name: "Submit review" }).click();
  await expect(page.getByText("Thank you! Your review will appear once it's checked.")).toBeVisible();

  await page.goto(`/p/${PRODUCT_SLUG}`);
  await expect(page.getByRole("heading", { name: "Reviews" })).toBeVisible();
  await expect(page.getByText(headline)).toHaveCount(0);

  await admin.goto("/admin/reviews");
  await firstVisit(admin.getByRole("heading", { name: "Reviews" })).toBeVisible();
  const review = admin.getByRole("listitem").filter({ hasText: headline });
  await review.getByRole("button", { name: "Approve" }).click();
  await expect(admin.getByText("Approved.", { exact: true })).toBeVisible();
  await expect(review).toHaveCount(0);

  await page.reload();
  await expect(page.getByText(headline)).toBeVisible();
  await adminContext.close();
});

test("a customer cancels a paid order and is refunded", async ({ page, request, baseURL }) => {
  acceptConfirms(page);
  await signInNewCustomer(page, request, baseURL!);
  await toCheckout(page);
  await placeOrder(page, "PREPAID");
  await expect(page.locator('[aria-current="step"]')).toHaveText("Confirmed");

  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByText(/^Order cancelled\. A refund of ₹[\d,.]+ has been/)).toBeVisible();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(page.getByText(/processed: banks take 5–7 working days/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
});

test("delivery is checked by PIN code on the product page and at checkout", async ({ page, request, baseURL }) => {
  await page.goto(`/p/${PRODUCT_SLUG}`);
  const pin = page.getByLabel("Check delivery");
  await pin.fill("560001");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText(/to 560001\. Cash on delivery available\./)).toBeVisible();
  await pin.fill("990001");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("Sorry, we don't deliver to 990001 yet.")).toBeVisible();

  await signInNewCustomer(page, request, baseURL!);
  await toCheckout(page, "980001");
  await page.getByRole("radio", { name: /Cash on delivery/ }).check();
  await page.getByRole("button", { name: /^Place order/ }).click();
  await expect(page.getByText("Cash on delivery isn't available for PIN code 980001. Please pay online.")).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);
});

test("an admin's banner leads the home page until it's deleted", async ({ page }) => {
  acceptConfirms(page);
  const sharp = (await import("sharp")).default;
  const image = await sharp({ create: { width: 1200, height: 500, channels: 3, background: "#2f5d62" } })
    .png()
    .toBuffer();
  const title = `Festive edit ${randomUUID().slice(0, 6)}`;

  await signInAdmin(page, "/admin/banners/new");
  await firstVisit(page.getByRole("heading", { name: "New banner" })).toBeVisible();
  await page.getByLabel(/^Image/).setInputFiles({ name: "banner.png", mimeType: "image/png", buffer: image });
  await expect(page.locator("form img")).toBeVisible();
  await page.getByLabel("Headline (optional)").fill(title);
  await page.getByLabel("Link (optional)").fill("/shop");
  await page.getByRole("button", { name: "Create banner" }).click();
  await expect(page).toHaveURL(/\/admin\/banners$/);

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole("link", { name: "Shop now" })).toHaveAttribute("href", "/shop");

  await page.goto("/admin/banners");
  await page.getByRole("link", { name: new RegExp(title) }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/admin\/banners$/);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
});

test("policy pages, sitemap, robots and security headers are in place", async ({ page, request }) => {
  const home = await request.get("/");
  expect(home.headers()["x-frame-options"]).toBe("DENY");
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");

  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Disallow: /checkout");
  expect(robots).toMatch(/Sitemap: .+\/sitemap\.xml/);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain(`/p/${PRODUCT_SLUG}</loc>`);
  expect(sitemap).toContain("/policies/returns</loc>");
  expect(sitemap).not.toContain("/admin");

  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Returns and refunds" }).click();
  await firstVisit(page.getByRole("heading", { level: 1, name: "Returns and refunds" })).toBeVisible();
  await expect(page.getByText(/Return or exchange within \d+ days of delivery\./)).toBeVisible();
  await page.getByRole("link", { name: "Contact us" }).first().click();
  await expect(page.getByRole("heading", { name: "Grievance officer" })).toBeVisible();
});
