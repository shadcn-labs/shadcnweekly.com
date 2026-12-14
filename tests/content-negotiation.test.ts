import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  appendVaryAccept,
  appendVaryUserAgent,
  prefersMarkdown,
} from "../src/lib/content-negotiation.ts";

describe("prefersMarkdown", () => {
  it("serves HTML to browsers without an Accept header", () => {
    assert.equal(prefersMarkdown(null), false);
    assert.equal(prefersMarkdown(""), false);
  });

  it("serves HTML to a browser Accept header", () => {
    assert.equal(
      prefersMarkdown("text/html,application/xhtml+xml,*/*;q=0.8"),
      false
    );
  });

  it("serves Markdown when Accept asks for it", () => {
    assert.equal(prefersMarkdown("text/markdown"), true);
    assert.equal(prefersMarkdown("text/x-markdown"), true);
  });

  it("matches the CDN rules: any mention of Markdown wins", () => {
    // Vercel routes cannot compare q-values, so the origin follows the same
    // rule as the CDN and serves Markdown here too.
    assert.equal(prefersMarkdown("text/html, text/markdown"), true);
    assert.equal(prefersMarkdown("text/markdown, */*"), true);
    assert.equal(prefersMarkdown("TEXT/MARKDOWN"), true);
  });

  it("honours an explicit rejection", () => {
    assert.equal(prefersMarkdown("text/markdown;q=0"), false);
    assert.equal(prefersMarkdown("text/html, text/markdown;q=0"), false);
  });

  it("ignores media types this site does not serve", () => {
    assert.equal(prefersMarkdown("application/json"), false);
    assert.equal(prefersMarkdown("image/png, image/webp"), false);
  });
});

describe("appendVaryAccept", () => {
  it("sets Vary when missing", () => {
    const headers = new Headers();
    appendVaryAccept(headers);
    assert.equal(headers.get("Vary"), "Accept");
  });

  it("appends Accept to an existing Vary value", () => {
    const headers = new Headers({ Vary: "Origin" });
    appendVaryAccept(headers);
    assert.equal(headers.get("Vary"), "Origin, Accept");
  });

  it("does not duplicate Accept", () => {
    const headers = new Headers({ Vary: "accept" });
    appendVaryAccept(headers);
    assert.equal(headers.get("Vary"), "accept");

    const mixed = new Headers({ Vary: "Origin, ACCEPT" });
    appendVaryAccept(mixed);
    assert.equal(mixed.get("Vary"), "Origin, ACCEPT");
  });
});

describe("appendVaryUserAgent", () => {
  it("sets Vary when missing", () => {
    const headers = new Headers();
    appendVaryUserAgent(headers);
    assert.equal(headers.get("Vary"), "User-Agent");
  });

  it("appends User-Agent after Accept", () => {
    const headers = new Headers({ Vary: "Accept" });
    appendVaryUserAgent(headers);
    assert.equal(headers.get("Vary"), "Accept, User-Agent");
  });

  it("does not duplicate User-Agent", () => {
    const headers = new Headers({ Vary: "accept, user-agent" });
    appendVaryUserAgent(headers);
    assert.equal(headers.get("Vary"), "accept, user-agent");
  });
});
