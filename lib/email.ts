import "server-only";

export type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Same key within 24 hours = sent once (Resend idempotency). */
  idempotencyKey?: string;
};

/**
 * Sends through Resend when RESEND_API_KEY is set; otherwise prints the email
 * to the server log (development). Throws if Resend refuses it.
 */
export async function sendEmail(email: Email): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    console.info(`[email not sent: RESEND_API_KEY/EMAIL_FROM not set] to=${email.to} subject="${email.subject}"`);
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "User-Agent": "clothing-store/1.0",
      ...(email.idempotencyKey && { "Idempotency-Key": email.idempotencyKey }),
    },
    body: JSON.stringify({
      from,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Resend refused the email (${response.status}): ${await response.text()}`);
  }
}
