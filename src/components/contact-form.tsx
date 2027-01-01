import { CornerDownLeft, LoaderCircle, Send } from "lucide-react";
import { useState } from "react";
import type { SyntheticEvent } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SITE } from "@/constants/site";
import {
  HONEYPOT_FIELD,
  INQUIRY_TYPE_LABELS,
  INQUIRY_TYPES,
} from "@/lib/contact";

const SEND_FAILED =
  "Your message could not be sent. Please try again or email us directly.";

/** Posts to `/api/contact.json`; returns an error message, or `null` once sent. */
const sendMessage = async (body: FormData) => {
  try {
    const response = await fetch("/api/contact.json", { body, method: "POST" });
    if (response.ok) {
      return null;
    }
    const result: { message?: string } = await response.json();
    return result.message ?? SEND_FAILED;
  } catch {
    return SEND_FAILED;
  }
};

/** The confirmation replaces the focused submit button, so it takes focus. */
const focusOnMount = (node: HTMLElement | null) => node?.focus();

const field = "flex flex-col gap-2";

export const ContactForm = () => {
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const isSending = status === "sending";

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSending) {
      return;
    }
    const body = new FormData(event.currentTarget);
    setStatus("sending");
    setError("");
    const failure = await sendMessage(body);
    setError(failure ?? "");
    setStatus(failure ? "idle" : "sent");
  };

  if (status === "sent") {
    return (
      <p ref={focusOnMount} tabIndex={-1} className="pt-2 outline-none">
        Thanks, your message is on its way. We will reply by email.
      </p>
    );
  }

  return (
    <form
      action="/api/contact.json"
      method="POST"
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 pt-2"
    >
      <input
        type="text"
        name={HONEYPOT_FIELD}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      <div className={field}>
        <Label htmlFor="contact-name">Name</Label>
        <Input
          id="contact-name"
          type="text"
          name="name"
          placeholder="John Doe"
          required
        />
      </div>

      <div className={field}>
        <Label htmlFor="contact-email">Email</Label>
        <Input
          id="contact-email"
          type="email"
          name="email"
          placeholder="john@doe.com"
          required
        />
      </div>

      <div className={field}>
        <Label htmlFor="contact-inquiry">Inquiry type</Label>
        <Select
          name="inquiry_type"
          defaultValue="general"
          items={INQUIRY_TYPE_LABELS}
        >
          <SelectTrigger id="contact-inquiry" className="w-full">
            <SelectValue placeholder="Select an inquiry type" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {INQUIRY_TYPES.map(({ label, value }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className={field}>
        <Label htmlFor="contact-subject">Subject</Label>
        <Input
          id="contact-subject"
          type="text"
          name="subject"
          placeholder="General: Brief description of your inquiry"
          required
        />
      </div>

      <div className={field}>
        <Label htmlFor="contact-message">Message</Label>
        <Textarea
          id="contact-message"
          name="message"
          placeholder="Hi, this is my message"
          className="min-h-36"
          required
        />
      </div>

      <div className="flex items-center gap-2">
        <Checkbox id="contact-no-emails" name="no_emails" value="yes" />
        <Label
          htmlFor="contact-no-emails"
          className="text-muted-foreground font-normal"
        >
          {`Don't send me emails about ${SITE.NAME}`}
        </Label>
      </div>

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-4">
        <Button type="submit" disabled={isSending}>
          {isSending ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Send aria-hidden="true" />
          )}
          {isSending ? "Sending" : "Send message"}
        </Button>
        <span className="text-muted-foreground inline-flex items-center gap-1 text-sm">
          or
          <Kbd>
            <CornerDownLeft size={14} aria-hidden="true" />
            Enter
          </Kbd>
          to send
        </span>
      </div>
    </form>
  );
};
