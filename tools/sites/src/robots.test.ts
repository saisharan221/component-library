import { describe, expect, it } from "bun:test";
import { allowedForCapture, crawlDelayFor, isAllowed, parseRobots } from "./robots.ts";

const AFFINE = `
User-agent: *
Allow: /
Disallow: /workspace/*
Disallow: /api/*

User-agent: PetalBot
Disallow: /
`;

const UMAMI_SHARE = `User-agent: *
Allow: /q/
Disallow: /
`;

const GITLAB = `
User-Agent: *
Disallow: /search
Disallow: /*/new
Crawl-delay: 1
`;

describe("robots.txt", () => {
  it("applies the * group to unknown agents", () => {
    const groups = parseRobots(AFFINE);
    expect(isAllowed(groups, "KesaiSites", "/")).toBe(true);
    expect(isAllowed(groups, "KesaiSites", "/workspace/abc/home")).toBe(false);
    expect(isAllowed(groups, "PetalBot/1.0", "/")).toBe(false);
  });

  it("lets the longest rule win, with Allow on a tie", () => {
    const groups = parseRobots(UMAMI_SHARE);
    expect(isAllowed(groups, "x", "/q/abc")).toBe(true);
    expect(isAllowed(groups, "x", "/share/abc")).toBe(false);
    expect(isAllowed(parseRobots("User-agent: *\nDisallow: /a\nAllow: /a"), "x", "/a")).toBe(true);
  });

  it("supports * and $ wildcards", () => {
    const groups = parseRobots(GITLAB);
    expect(isAllowed(groups, "x", "/gitlab-org/gitlab/-/issues")).toBe(true);
    expect(isAllowed(groups, "x", "/gitlab-org/gitlab/-/issues/new")).toBe(false);
    expect(isAllowed(groups, "x", "/search?q=a")).toBe(false);
    const dollar = parseRobots("User-agent: *\nDisallow: /*/print$");
    expect(isAllowed(dollar, "x", "/guidance/print")).toBe(false);
    expect(isAllowed(dollar, "x", "/guidance/print/more")).toBe(true);
  });

  it("reads crawl-delay and treats empty Disallow as allow-all", () => {
    expect(crawlDelayFor(parseRobots(GITLAB), "x")).toBe(1);
    expect(isAllowed(parseRobots("User-agent: *\nDisallow:"), "x", "/anything")).toBe(true);
    expect(isAllowed(parseRobots(""), "x", "/anything")).toBe(true);
  });

  it("requires both our token and * to allow a capture", () => {
    const groups = parseRobots(
      "User-agent: KesaiSites\nAllow: /\n\nUser-agent: *\nDisallow: /private",
    );
    expect(allowedForCapture(groups, "KesaiSites", "https://a.test/private/x")).toBe(false);
    expect(allowedForCapture(groups, "KesaiSites", "https://a.test/public")).toBe(true);
  });
});
