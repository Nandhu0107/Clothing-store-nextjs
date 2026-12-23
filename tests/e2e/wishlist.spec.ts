import { expect, test } from "@playwright/test";
import { addToBag, createCustomer, PRODUCT_NAME, PRODUCT_SLUG, signIn } from "./helpers";

// Role locators skip hidden elements. getByText doesn't, and React briefly
// keeps a hidden copy of streamed content (<div hidden id="S:…">).
const productCard = (page: import("@playwright/test").Page) =>
  page.getByRole("heading", { name: PRODUCT_NAME, level: 3 });

test("saving while signed out asks to sign in, then saves and comes back", async ({
  page,
  request,
  baseURL,
}) => {
  const customer = await createCustomer(request, baseURL!);
  await page.goto(`/p/${PRODUCT_SLUG}`);

  await page.getByRole("button", { name: "Save to wishlist" }).first().click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await signIn(page, customer.email, customer.password);

  // The pathname, not a regex on the URL: the login URL itself ends in "next=/p/…".
  await page.waitForURL((url) => url.pathname === `/p/${PRODUCT_SLUG}`);
  await expect(page.getByRole("button", { name: "Remove from wishlist" }).first()).toBeVisible();

  await page.goto("/account/wishlist");
  await expect(page.getByRole("heading", { name: "Wishlist" })).toBeVisible();
  await expect(productCard(page)).toBeVisible();

  await page.getByRole("button", { name: `Remove ${PRODUCT_NAME} from wishlist` }).click();
  await expect(page.getByText("Your wishlist is empty")).toBeVisible();
});

test("a signed-in shopper moves a bag item to the wishlist", async ({ page, request, baseURL }) => {
  const customer = await createCustomer(request, baseURL!);
  await page.goto("/login?next=/p/" + PRODUCT_SLUG);
  await signIn(page, customer.email, customer.password);
  // The pathname, not a regex on the URL: the login URL itself ends in "next=/p/…".
  await page.waitForURL((url) => url.pathname === `/p/${PRODUCT_SLUG}`);

  // Waits for the size to be picked and the bag panel to open: going to /cart
  // straight after the click could beat the add (or hydration).
  await addToBag(page);
  await page.goto("/cart");

  await page.getByRole("button", { name: `Move to wishlist: ${PRODUCT_NAME}` }).click();
  await expect(page.getByText("Your bag is empty")).toBeVisible();

  await page.goto("/account/wishlist");
  await expect(productCard(page)).toBeVisible();
});
