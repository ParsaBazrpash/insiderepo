import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export type SyntheticSize = "small" | "medium" | "large";

export const SYNTHETIC_MODULES: Record<SyntheticSize, number> = {
  small: 60,
  medium: 1_200,
  large: 10_000,
};

/**
 * Writes a deterministic TypeScript repository with relative and aliased
 * imports, cross-module calls, classes, Next.js route handlers, an Express
 * server, tests, and a small number of backward imports that form cycles.
 */
export async function generateSyntheticRepository(
  root: string,
  size: SyntheticSize,
): Promise<{ files: number; bytes: number }> {
  const moduleCount = SYNTHETIC_MODULES[size];
  const random = seededRandom(0x1f2e3d4c + moduleCount);
  const domainCount = Math.max(3, Math.round(Math.sqrt(moduleCount / 8)));
  const modules = Array.from({ length: moduleCount }, (_, index) => ({
    index,
    domain: `domain${index % domainCount}`,
    name: `module${index}`,
  }));
  const pathOf = (index: number) => {
    const item = modules[index];
    if (!item) throw new Error(`Unknown module ${index}`);
    return `src/${item.domain}/${item.name}.ts`;
  };

  await rm(root, { recursive: true, force: true });
  await mkdir(root, { recursive: true });
  const written = { files: 0, bytes: 0 };
  const write = async (relative: string, contents: string) => {
    const absolute = path.join(root, relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, contents);
    written.files += 1;
    written.bytes += Buffer.byteLength(contents);
  };

  await write(
    "package.json",
    `${JSON.stringify(
      {
        name: `synthetic-${size}`,
        private: true,
        main: "src/index.ts",
        dependencies: { express: "^5.0.0", next: "^16.0.0", react: "^19.0.0" },
      },
      null,
      2,
    )}\n`,
  );
  await write(
    "tsconfig.json",
    `${JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["src/*"] } } }, null, 2)}\n`,
  );
  await write(".gitignore", "generated-output/\n");

  for (const item of modules) {
    const imports = new Map<number, string>();
    const dependencyCount = item.index === 0 ? 0 : 2 + Math.floor(random() * 4);
    for (let count = 0; count < dependencyCount; count += 1) {
      const backward = random() < 0.015 && item.index < moduleCount - 1;
      const target = backward
        ? item.index +
          1 +
          Math.floor(random() * Math.min(25, moduleCount - item.index - 1))
        : Math.floor(random() * item.index);
      if (target === item.index) continue;
      imports.set(target, `fn${target}a`);
    }
    const lines: string[] = [];
    for (const [target, symbol] of imports) {
      const targetPath = pathOf(target);
      const specifier =
        random() < 0.25
          ? `@/${targetPath.slice("src/".length, -".ts".length)}`
          : relativeSpecifier(pathOf(item.index), targetPath);
      lines.push(`import { ${symbol} } from "${specifier}";`);
    }
    if (random() < 0.3) lines.push(`import { z } from "zod";`);
    const calls = [...imports.values()]
      .map((symbol) => `  total += ${symbol}(input + ${item.index});`)
      .join("\n");
    lines.push(
      "",
      `export interface Options${item.index} {`,
      "  limit: number;",
      "  label?: string;",
      "}",
      "",
      `export type Result${item.index} = { value: number; label: string };`,
      "",
      `export function fn${item.index}a(input: number): number {`,
      "  let total = input;",
      calls,
      `  if (total > ${item.index * 3}) total = fn${item.index}b(total);`,
      "  for (let step = 0; step < 3; step += 1) total += step;",
      "  return total;",
      "}",
      "",
      `export function fn${item.index}b(value: number): number {`,
      "  return value > 10 ? helper(value) : value * 2;",
      "}",
      "",
      "function helper(value: number): number {",
      "  return value % 7 === 0 ? value / 7 : value + 1;",
      "}",
      "",
      `export class Service${item.index} {`,
      `  constructor(private readonly options: Options${item.index}) {}`,
      "",
      `  run(input: number): Result${item.index} {`,
      "    const value = this.compute(input);",
      `    return { value, label: this.options.label ?? "service${item.index}" };`,
      "  }",
      "",
      "  private compute(input: number): number {",
      `    return fn${item.index}a(Math.min(input, this.options.limit));`,
      "  }",
      "}",
      "",
    );
    await write(pathOf(item.index), lines.join("\n"));
    if (item.index % 10 === 3) {
      const testPath = `src/${item.domain}/__tests__/${item.name}.test.ts`;
      await write(
        testPath,
        [
          `import { fn${item.index}a } from "${relativeSpecifier(testPath, pathOf(item.index))}";`,
          "",
          `export function check${item.index}() {`,
          `  return fn${item.index}a(1) > 0;`,
          "}",
          "",
        ].join("\n"),
      );
    }
    if (item.index % 40 === 7) {
      const routePath = `app/api/${item.domain}/${item.name}/route.ts`;
      await write(
        routePath,
        [
          `import { fn${item.index}a } from "@/${item.domain}/${item.name}";`,
          "",
          "export async function GET() {",
          `  return Response.json({ value: fn${item.index}a(1) });`,
          "}",
          "",
          "export async function POST(request: Request) {",
          "  const body = await request.text();",
          `  return Response.json({ value: fn${item.index}a(body.length) });`,
          "}",
          "",
        ].join("\n"),
      );
    }
  }

  const routed = modules.filter((item) => item.index % 25 === 5).slice(0, 200);
  await write(
    "src/server.ts",
    [
      'import express from "express";',
      ...routed.map(
        (item) =>
          `import { fn${item.index}a } from "${relativeSpecifier("src/server.ts", pathOf(item.index))}";`,
      ),
      "",
      "const app = express();",
      ...routed.map(
        (item) =>
          `app.get("/${item.domain}/${item.name}", (_request, response) => { response.json(fn${item.index}a(1)); });`,
      ),
      "app.listen(3000);",
      "",
    ].join("\n"),
  );
  await write(
    "src/index.ts",
    [
      `import { fn${moduleCount - 1}a } from "./${modules[moduleCount - 1]?.domain}/${modules[moduleCount - 1]?.name}";`,
      "",
      `export function main() {`,
      `  return fn${moduleCount - 1}a(1);`,
      "}",
      "",
    ].join("\n"),
  );
  return written;
}

function relativeSpecifier(from: string, to: string): string {
  const relative = path.posix
    .relative(path.posix.dirname(from), to)
    .replace(/\.ts$/, "");
  return relative.startsWith(".") ? relative : `./${relative}`;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}
