import { describe, it, expect } from "vitest";
import { isCurrentGeneration } from "./generationGuard";

describe("generation guard", () => {
  it("allows the current generation", () => {
    expect(isCurrentGeneration(2, 2)).toBe(true);
  });

  it("rejects a stale generation", () => {
    expect(isCurrentGeneration(2, 1)).toBe(false);
  });
});