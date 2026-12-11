import { describe, expect, it } from "vitest";
import type { ArchitectureEdge } from "@insiderepo/shared";
import { findDependencyCycles } from "./index";

const edge = (
  source: string,
  target: string,
  kind: ArchitectureEdge["kind"] = "imports",
): ArchitectureEdge => ({
  id: `${source}-${target}`,
  source,
  target,
  kind,
  confidence: "certain",
  evidence: [],
});

describe("findDependencyCycles", () => {
  it("returns a canonical cycle without duplicates", () => {
    expect(
      findDependencyCycles([edge("a", "b"), edge("b", "c"), edge("c", "a")]),
    ).toEqual([{ nodeIds: ["a", "b", "c"] }]);
  });

  it("ignores containment relationships", () => {
    expect(
      findDependencyCycles([edge("a", "b", "contains"), edge("b", "a")]),
    ).toEqual([]);
  });
});
