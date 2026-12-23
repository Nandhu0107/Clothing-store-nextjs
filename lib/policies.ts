import type { CheckoutSettings } from "@/lib/checkout/pricing";
import { formatINR } from "@/lib/money";
import type { BusinessSettings } from "@/lib/validators/business";

// Store policies, written from the admin's business settings. Plain-language
// starting points: have them reviewed by a lawyer before launch.

export type Policy = { slug: string; title: string; summary: string; sections: { heading: string; body: string[] }[] };

export const POLICY_LINKS = [
  { slug: "about", title: "About us" },
  { slug: "contact", title: "Contact us" },
  { slug: "shipping", title: "Shipping policy" },
  { slug: "returns", title: "Returns and refunds" },
  { slug: "privacy", title: "Privacy policy" },
  { slug: "terms", title: "Terms of use" },
] as const;

export type PolicySlug = (typeof POLICY_LINKS)[number]["slug"];

const missing = "(not set yet)";

export function buildPolicy(slug: PolicySlug, b: BusinessSettings, c: CheckoutSettings, storeName: string): Policy {
  const name = b.legalName || storeName;
  const email = b.contactEmail || missing;
  const phone = b.contactPhone || missing;
  const address = b.address || missing;
  const days = b.returnWindowDays;
  const contactLines = [`Email: ${email}`, `Phone: ${phone}`, `Address: ${address}`];

  switch (slug) {
    case "about":
      return {
        slug,
        title: "About us",
        summary: `${storeName} is run by ${name}.`,
        sections: [
          {
            heading: "Who we are",
            body: [
              `${storeName} is an online clothing store run by ${name}${b.gstin ? ` (GSTIN ${b.gstin})` : ""}. We sell our own range and deliver across India.`,
              "Every order is packed by our team and shipped with a tracked courier. Sizes not right? Exchanges and returns are easy.",
            ],
          },
          { heading: "Get in touch", body: contactLines },
        ],
      };
    case "contact":
      return {
        slug,
        title: "Contact us",
        summary: "Questions about an order, a size or a return? We're here to help.",
        sections: [
          { heading: "Customer care", body: [...contactLines, "We reply within one working day."] },
          {
            heading: "Grievance officer",
            body: [
              `As required by the Consumer Protection (E-Commerce) Rules, 2020, our grievance officer is ${b.grievanceOfficer || missing}.`,
              `Write to ${email} with your order number. We acknowledge complaints within 48 hours and resolve them within one month.`,
            ],
          },
        ],
      };
    case "shipping":
      return {
        slug,
        title: "Shipping policy",
        summary: "Where we deliver, how long it takes and what it costs.",
        sections: [
          {
            heading: "Delivery charges",
            body: [
              `Delivery is free on orders of ${formatINR(c.freeShippingThresholdPaise)} or more (after any coupon). Below that, delivery costs ${formatINR(c.flatShippingFeePaise)}.`,
              c.codEnabled
                ? `Cash on delivery is available for orders up to ${formatINR(c.codMaxOrderPaise)}${c.codFeePaise ? `, with a fee of ${formatINR(c.codFeePaise)}` : ""}, where the courier offers it.`
                : "Cash on delivery isn't offered at the moment; pay online by UPI, card, net banking or wallet.",
            ],
          },
          {
            heading: "Dispatch and delivery times",
            body: [
              "Orders are usually packed and handed to the courier within 1–2 working days.",
              "Delivery takes 2–7 days depending on your PIN code. Check your PIN code on any product page for an estimate.",
              "You'll get an email with the tracking number when your order ships, and you can follow it from Your orders.",
            ],
          },
          {
            heading: "If delivery fails",
            body: [
              "The courier tries up to three times. If the parcel comes back to us, we'll contact you. Prepaid orders that can't be delivered are refunded, less the delivery charge.",
            ],
          },
        ],
      };
    case "returns":
      return {
        slug,
        title: "Returns and refunds",
        summary: days > 0 ? `Return or exchange within ${days} days of delivery.` : "Returns are currently not accepted.",
        sections: [
          {
            heading: "Cancelling an order",
            body: [
              "You can cancel from Your orders until the order ships. Paid orders are refunded in full to the original payment method.",
            ],
          },
          {
            heading: "Returns and size exchanges",
            body:
              days > 0
                ? [
                    `Ask for a return or a different size within ${days} days of delivery, from Your orders. Items must be unused, unwashed and with their tags.`,
                    "We'll arrange a pickup from your address. Once the item reaches us and passes a quick check, we refund it or send the new size.",
                    "Innerwear and items marked as non-returnable can't be returned for hygiene reasons.",
                  ]
                : ["We don't accept returns at the moment, except for damaged or wrong items (see below)."],
          },
          {
            heading: "Refunds",
            body: [
              "Online payments are refunded to the original payment method. Banks usually take 5–7 working days to show it.",
              "Cash-on-delivery orders are refunded by UPI or bank transfer; we'll ask for your details.",
              "Delivery and cash-on-delivery charges aren't refunded, unless the item was damaged or wrong.",
            ],
          },
          {
            heading: "Damaged or wrong item",
            body: [`Tell us within 48 hours of delivery at ${email}, with photos, and we'll replace or refund it at no cost.`],
          },
        ],
      };
    case "privacy":
      return {
        slug,
        title: "Privacy policy",
        summary: `How ${name} collects and uses your personal data, under India's Digital Personal Data Protection Act, 2023.`,
        sections: [
          {
            heading: "What we collect",
            body: [
              "Your name, email address and phone number when you create an account; delivery addresses; your orders, bag and wishlist.",
              "We don't see or store card or bank details: online payments are handled by Razorpay.",
            ],
          },
          {
            heading: "How we use it",
            body: [
              "To deliver your orders, send order and delivery updates, handle returns and refunds, keep your account working, and meet tax and legal duties.",
              "We share only what's needed with our partners: Razorpay (payments), our courier partners (name, address and phone, to deliver) and our email provider (to send order emails). We don't sell your data.",
            ],
          },
          {
            heading: "Cookies",
            body: ["We use only essential cookies: to keep you signed in and to remember your bag."],
          },
          {
            heading: "How long we keep it",
            body: [
              "Account data is kept while your account is open. Order and invoice records are kept for 8 years, as Indian tax law requires.",
            ],
          },
          {
            heading: "Your rights",
            body: [
              `You can ask to see, correct or delete your personal data, or withdraw consent, by writing to ${email}. Complaints go to our grievance officer, ${b.grievanceOfficer || missing}, at the same address.`,
            ],
          },
        ],
      };
    case "terms":
      return {
        slug,
        title: "Terms of use",
        summary: `The terms for buying from ${storeName}.`,
        sections: [
          {
            heading: "Who you're buying from",
            body: [`This store is run by ${name}, ${address}.`],
          },
          {
            heading: "Prices and orders",
            body: [
              "Prices are in Indian rupees and include GST. Delivery charges are shown at checkout before you pay.",
              "An order is confirmed when payment succeeds (or, for cash on delivery, when we confirm it). If an item turns out to be unavailable or wrongly priced, we'll cancel it and refund you in full.",
            ],
          },
          {
            heading: "Your account",
            body: ["Keep your password safe. You're responsible for orders placed from your account."],
          },
          {
            heading: "Law",
            body: [
              `These terms are governed by the laws of India. Disputes fall under the courts where ${name} is registered${b.storeState ? ` (${b.storeState})` : ""}.`,
            ],
          },
        ],
      };
  }
}
