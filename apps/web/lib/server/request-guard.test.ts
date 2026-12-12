import { describe, expect, it } from "vitest";
import { isLoopbackHost, isTrustedLocalRequest } from "./request-guard";

function request(headers: Record<string, string>): Request {
  return new Request("http://127.0.0.1:3000/api/analyze", {
    method: "POST",
    headers,
  });
}

describe("local request guard", () => {
  it("accepts same-origin loopback requests", () => {
    expect(
      isTrustedLocalRequest(
        request({ host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000" }),
      ),
    ).toBe(true);
    expect(isTrustedLocalRequest(request({ host: "localhost:4100" }))).toBe(
      true,
    );
    expect(
      isTrustedLocalRequest(
        request({ host: "[::1]:3000", origin: "http://[::1]:3000" }),
      ),
    ).toBe(true);
  });

  it("rejects DNS-rebinding hosts even when Origin matches Host", () => {
    expect(
      isTrustedLocalRequest(
        request({ host: "evil.test:3000", origin: "http://evil.test:3000" }),
      ),
    ).toBe(false);
    expect(
      isTrustedLocalRequest(request({ host: "127.0.0.1.evil.test:3000" })),
    ).toBe(false);
  });

  it("rejects cross-origin and cross-site loopback requests", () => {
    expect(
      isTrustedLocalRequest(
        request({ host: "127.0.0.1:3000", origin: "https://evil.test" }),
      ),
    ).toBe(false);
    expect(
      isTrustedLocalRequest(
        request({ host: "127.0.0.1:3000", origin: "http://127.0.0.1:4000" }),
      ),
    ).toBe(false);
    expect(
      isTrustedLocalRequest(
        request({ host: "127.0.0.1:3000", "sec-fetch-site": "cross-site" }),
      ),
    ).toBe(false);
    expect(
      isTrustedLocalRequest(
        request({ host: "127.0.0.1:3000", origin: "null" }),
      ),
    ).toBe(false);
  });

  it("does not trust forwarded host headers", () => {
    expect(
      isTrustedLocalRequest(
        request({
          host: "evil.test",
          "x-forwarded-host": "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
        }),
      ),
    ).toBe(false);
  });

  it("parses loopback hosts strictly", () => {
    expect(isLoopbackHost("LOCALHOST:3000")).toBe(true);
    expect(isLoopbackHost("user@127.0.0.1")).toBe(false);
    expect(isLoopbackHost("127.0.0.1/path")).toBe(false);
    expect(isLoopbackHost("0.0.0.0:3000")).toBe(false);
  });
});
