import { describe, expect, it } from "vitest";
import {
  TITLE_REQUIRED,
  TITLE_TOO_LONG,
  validateTask,
} from "@/lib/tasks/validate";

describe("validateTask", () => {
  it("requires a title", () => {
    expect(validateTask({ title: "" })).toEqual({ title: TITLE_REQUIRED });
    expect(validateTask({ title: "   " })).toEqual({ title: TITLE_REQUIRED });
    expect(validateTask({})).toEqual({ title: TITLE_REQUIRED });
    expect(validateTask({ title: 5 })).toEqual({ title: TITLE_REQUIRED });
  });

  it("accepts valid titles", () => {
    expect(validateTask({ title: "x" })).toEqual({});
    expect(validateTask({ title: "a".repeat(200) })).toEqual({});
    expect(validateTask({ title: "😀".repeat(200) })).toEqual({});
  });

  it("rejects a title over 200 characters", () => {
    expect(validateTask({ title: "a".repeat(201) })).toEqual({
      title: TITLE_TOO_LONG,
    });
  });
});
