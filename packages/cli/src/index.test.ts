import { createServer } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createProgram, parsePort, parseTimeout } from "./index";
import {
  browserCommand,
  startLocalServer,
  workspaceUrl,
} from "./workspace-server";

afterEach(() => {
  process.exitCode = undefined;
});

describe("CLI", () => {
  it("exposes the documented command surface", () => {
    const commands = createProgram()
      .commands.filter((command) => command.name() !== "detect")
      .map((command) => command.name());
    expect(commands).toEqual(["open", "analyze", "export"]);
  });

  it("validates ports and timeouts", () => {
    expect(parsePort("4312")).toBe(4312);
    expect(() => parsePort("0")).toThrow(/1 to 65535/);
    expect(() => parsePort("3000.5")).toThrow(/1 to 65535/);
    expect(parseTimeout("2.5")).toBe(2500);
    expect(() => parseTimeout("601")).toThrow(/at most 600/);
  });

  it("encodes repository paths in loopback workspace URLs", () => {
    expect(workspaceUrl("http://127.0.0.1:4100", "/tmp/a repo")).toBe(
      "http://127.0.0.1:4100/workspace?repository=%2Ftmp%2Fa+repo",
    );
    expect(
      workspaceUrl("http://127.0.0.1:4100", "/tmp/repo", [
        "generated/",
        "*.snap",
      ]),
    ).toContain("exclude=generated%2F&exclude=*.snap");
  });

  it("uses argument arrays instead of a shell for browser launch", () => {
    const url = "http://127.0.0.1:3000/workspace?repository=x%26bad";
    expect(browserCommand("darwin", url)).toEqual({
      executable: "open",
      arguments: [url],
    });
    expect(browserCommand("linux", url)).toEqual({
      executable: "xdg-open",
      arguments: [url],
    });
    expect(browserCommand("win32", url).arguments.at(-1)).toBe(url);
  });

  it("reports occupied loopback ports before launching the app", async () => {
    const occupied = createServer();
    const listening = await new Promise<boolean>((resolve, reject) => {
      occupied.once("error", (error: NodeJS.ErrnoException) => {
        if (error.code === "EPERM") resolve(false);
        else reject(error);
      });
      occupied.listen(0, "127.0.0.1", () => resolve(true));
    });
    if (!listening) return;
    const address = occupied.address();
    if (!address || typeof address === "string")
      throw new Error("Expected a TCP port.");
    try {
      await expect(startLocalServer(address.port)).rejects.toThrow(
        `Port ${address.port} is already in use.`,
      );
    } finally {
      await new Promise<void>((resolve, reject) =>
        occupied.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });
});
