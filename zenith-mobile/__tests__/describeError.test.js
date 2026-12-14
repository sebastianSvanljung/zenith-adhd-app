import { describeError } from "../src/utils/describeError";

describe("describeError", () => {
  it("gives the message of an Error", () => {
    expect(describeError(new Error("iOS refused the schedule"))).toBe("iOS refused the schedule");
  });

  it("turns anything else that was thrown into text", () => {
    expect(describeError("plain text")).toBe("plain text");
    expect(describeError(404)).toBe("404");
    expect(describeError(undefined)).toBe("undefined");
    expect(describeError({ code: "E_FAIL" })).toBe("[object Object]");
  });
});
