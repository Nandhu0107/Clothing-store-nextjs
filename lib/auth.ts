import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { CART_COOKIE, isCartToken } from "@/lib/cart/cookie";
import { db } from "@/lib/db";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

/** True when Google sign-in credentials are configured. */
export const googleEnabled = Boolean(googleClientId && googleClientSecret);

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // Email verification and password reset emails are wired up with the
    // email provider in Phase 4.
  },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: googleClientId!,
          clientSecret: googleClientSecret!,
          prompt: "select_account",
        },
      }
    : {},
  hooks: {
    // After any sign-in or sign-up (email or Google), move the visitor's
    // guest bag into their account bag and drop the guest cookie.
    after: createAuthMiddleware(async (ctx) => {
      const session = ctx.context.newSession;
      const token = ctx.getCookie(CART_COOKIE);
      if (!session || !isCartToken(token)) return;
      try {
        // Loaded lazily: server/cart is server-only and the seed script also
        // imports this file.
        const { mergeGuestCart } = await import("@/server/cart");
        await mergeGuestCart(token, session.user.id);
        ctx.setCookie(CART_COOKIE, "", { path: "/", maxAge: 0 });
      } catch (error) {
        // Never block sign-in over the bag; the guest bag stays for a retry.
        console.error("Guest bag merge failed", error);
      }
    }),
  },
  plugins: [
    // Adds `role` ("user" | "admin") and ban fields to users.
    admin({ defaultRole: "user", adminRoles: ["admin"] }),
    // Must stay last: lets Server Actions set auth cookies.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
