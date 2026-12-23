import { execFileSync } from "node:child_process";
import { PRODUCT_SLUG } from "./helpers";

/** Keeps enough stock of the sample product for repeated runs (see top-up-stock.mts). */
export default function globalSetup() {
  execFileSync("npx", ["tsx", "tests/e2e/top-up-stock.mts", PRODUCT_SLUG], { stdio: "inherit", shell: true });
}
