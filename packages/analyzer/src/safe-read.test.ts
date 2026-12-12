import { execFileSync } from "node:child_process";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readRepositoryText, UnsafeFileError } from "./safe-read";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), "insiderepo-read-"));
  temporaryDirectories.push(directory);
  return directory;
}

describe("readRepositoryText", () => {
  it("reads regular files within the byte limit", async () => {
    const directory = await temporaryDirectory();
    await writeFile(path.join(directory, "a.ts"), "export const a = 1;");
    await expect(
      readRepositoryText(path.join(directory, "a.ts"), 100),
    ).resolves.toBe("export const a = 1;");
  });

  it("rejects files above the byte limit", async () => {
    const directory = await temporaryDirectory();
    await writeFile(path.join(directory, "big.ts"), "x".repeat(101));
    await expect(
      readRepositoryText(path.join(directory, "big.ts"), 100),
    ).rejects.toMatchObject({ code: "file-too-large" });
  });

  it.skipIf(process.platform === "win32")(
    "refuses symbolic links and non-regular files without blocking",
    async () => {
      const directory = await temporaryDirectory();
      await writeFile(path.join(directory, "target.ts"), "export {}");
      await symlink(
        path.join(directory, "target.ts"),
        path.join(directory, "link.ts"),
      );
      execFileSync("mkfifo", [path.join(directory, "pipe.ts")]);
      await expect(
        readRepositoryText(path.join(directory, "link.ts"), 100),
      ).rejects.toMatchObject({ code: "ELOOP" });
      await expect(
        readRepositoryText(path.join(directory, "pipe.ts"), 100),
      ).rejects.toBeInstanceOf(UnsafeFileError);
      await expect(readRepositoryText("/dev/zero", 100)).rejects.toMatchObject({
        code: "not-regular-file",
      });
    },
  );
});
