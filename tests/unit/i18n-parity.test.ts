import { describe, expect, it } from "vitest";
import { en } from "@shared/i18n/en";
import { vi as viDict } from "@shared/i18n/vi";

function collectLeafEntries(
  obj: unknown,
  prefix = ""
): Array<{ key: string; value: unknown }> {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    return [{ key: prefix, value: obj }];
  }
  const entries: Array<{ key: string; value: unknown }> = [];
  for (const [k, v] of Object.entries(obj)) {
    const nextPrefix = prefix ? `${prefix}.${k}` : k;
    entries.push(...collectLeafEntries(v, nextPrefix));
  }
  return entries;
}

describe("i18n VI / EN Dictionary Parity", () => {
  it("has identical keys and non-empty strings in both vi and en dictionaries", () => {
    const viEntries = collectLeafEntries(viDict);
    const enEntries = collectLeafEntries(en);

    const viMap = new Map(viEntries.map((e) => [e.key, e.value]));
    const enMap = new Map(enEntries.map((e) => [e.key, e.value]));

    expect(Array.from(viMap.keys()).sort()).toEqual(
      Array.from(enMap.keys()).sort()
    );

    for (const [key, val] of viMap.entries()) {
      expect(typeof val, `vi.${key} must be string`).toBe("string");
      expect(String(val).trim().length, `vi.${key} must not be empty`).toBeGreaterThan(0);
    }

    for (const [key, val] of enMap.entries()) {
      expect(typeof val, `en.${key} must be string`).toBe("string");
      expect(String(val).trim().length, `en.${key} must not be empty`).toBeGreaterThan(0);
    }
  });
});
