import { describe, expect, it } from "vitest";
import { changeQuantity, isValidQuantity } from "./quantity";

describe("quantity buttons", () => {
  it("increments and decrements pieces in whole units", () => {
    expect(changeQuantity(1, 1, "piece")).toBe(2);
    expect(changeQuantity(2, -1, "piece")).toBe(1);
    expect(changeQuantity(1, -1, "piece")).toBe(1);
  });

  it("uses tenth-kilo steps without floating-point drift", () => {
    expect(changeQuantity(1, 1, "kg")).toBe(1.1);
    expect(changeQuantity(1.2, 1, "kg")).toBe(1.3);
    expect(changeQuantity(0.4, -1, "kg")).toBe(0.3);
    expect(changeQuantity(0.1, -1, "kg")).toBe(0.01);
    expect(changeQuantity(0.25, 1, "kg")).toBe(0.35);
  });

  it("allows hundredth-kilo quantities but keeps pieces whole", () => {
    expect(isValidQuantity(0.3, "kg")).toBe(true);
    expect(isValidQuantity(1.1, "kg")).toBe(true);
    expect(isValidQuantity(0.25, "kg")).toBe(true);
    expect(isValidQuantity(0.001, "kg")).toBe(false);
    expect(isValidQuantity(1.1, "piece")).toBe(false);
  });
});
