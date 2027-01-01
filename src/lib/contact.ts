import { z } from "zod";

export const INQUIRY_TYPES = [
  { label: "General", value: "general" },
  { label: "Submit a link", value: "link-submission" },
  { label: "Sponsorship", value: "sponsorship" },
  { label: "Feedback", value: "feedback" },
  { label: "Bug report", value: "bug-report" },
  { label: "Press", value: "press" },
  { label: "Other", value: "other" },
] as const;

export const INQUIRY_TYPE_LABELS = Object.fromEntries(
  INQUIRY_TYPES.map(({ label, value }) => [value, label])
);

/** Hidden field people never see; only bots fill it in. */
export const HONEYPOT_FIELD = "_honey";

const required = (message: string) => z.string(message).trim().min(1, message);

/** Zod's default rule rejects valid addresses such as `alex=alerts@example.com`. */
const email = z.email({
  error: "Enter a valid email address.",
  pattern: z.regexes.rfc5322Email,
});

export const contactSchema = z.object({
  email: z.string().trim().pipe(email),
  inquiry_type: z.enum(INQUIRY_TYPES.map(({ value }) => value)),
  message: required("Enter a message."),
  name: required("Enter your name."),
  no_emails: z.literal("yes").optional(),
  subject: required("Enter a subject."),
});
