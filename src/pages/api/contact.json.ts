import type { APIRoute } from "astro";

import { SITE } from "@/constants/site";
import {
  contactSchema,
  HONEYPOT_FIELD,
  INQUIRY_TYPE_LABELS,
} from "@/lib/contact";
import { sendToInbox } from "@/lib/mailer";

export const prerender = false;

const reply = (status: number, message: string) =>
  Response.json(
    { message },
    { headers: { "Cache-Control": "no-store" }, status }
  );

/**
 * Emails a contact form submission to the inbox. Astro's
 * `security.checkOrigin` already rejects form posts from other sites.
 */
// oxlint-disable-next-line sonarjs/function-name
export const POST: APIRoute = async ({ request }) => {
  let data: FormData;
  try {
    data = await request.formData();
  } catch {
    return reply(400, "Send the contact form as form data.");
  }

  // Honeypot: pretend it worked so bots do not learn to skip the field.
  if (data.get(HONEYPOT_FIELD)) {
    return reply(200, "Message sent.");
  }

  const parsed = contactSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) {
    return reply(
      400,
      parsed.error.issues[0]?.message ?? "Check the form and try again."
    );
  }

  const contact = parsed.data;
  try {
    await sendToInbox({
      replyTo: { address: contact.email, name: contact.name },
      senderName: `${contact.name} (${SITE.NAME} contact)`,
      subject: contact.subject,
      text: [
        contact.message,
        "",
        "---",
        `Name: ${contact.name}`,
        `Email: ${contact.email}`,
        `Inquiry type: ${INQUIRY_TYPE_LABELS[contact.inquiry_type]}`,
        `Emails about ${SITE.NAME}: ${contact.no_emails ? "No" : "Yes"}`,
      ].join("\n"),
    });
    return reply(200, "Message sent.");
  } catch (error) {
    console.error("[contact] Sending failed", error);
    return reply(
      502,
      "Your message could not be sent. Please try again or email us directly."
    );
  }
};
