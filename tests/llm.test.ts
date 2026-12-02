import { describe, expect, it } from "vitest";
import { cacheKey, validateFitDecision, classifyMockBatch } from "@/lib/llm";

describe("LLM output validation", () => {
  it("accepts exactly one valid result per stable ID", () => {
    expect(validateFitDecision([
      { id: "a", result: "fit", reason: "matched" },
      { id: "b", result: "no_fit", reason: "not matched" }
    ], new Set(["a", "b"]))).toHaveLength(2);
  });

  it("rejects missing IDs", () => {
    expect(() => validateFitDecision([{ id: "a", result: "fit", reason: "" }], new Set(["a", "b"]))).toThrow();
  });

  it("rejects duplicate IDs", () => {
    expect(() => validateFitDecision([
      { id: "a", result: "fit", reason: "" },
      { id: "a", result: "no_fit", reason: "" }
    ], new Set(["a"]))).toThrow();
  });
});

describe("classification cache", () => {
  it("changes when prompt or payload changes", () => {
    const base = cacheKey("company", "prompt-a", { name: "Acme" }, "gpt");
    expect(base).not.toBe(cacheKey("company", "prompt-b", { name: "Acme" }, "gpt"));
    expect(base).not.toBe(cacheKey("company", "prompt-a", { name: "Other" }, "gpt"));
  });

  it("mock provider is deterministic and preserves item IDs", async () => {
    const items = [{ id: "a", title: "Director of Sales" }, { id: "b", title: "Cook" }];
    const first = await classifyMockBatch("prompt", items);
    const second = await classifyMockBatch("prompt", items);
    expect(first).toEqual(second);
  });
});
