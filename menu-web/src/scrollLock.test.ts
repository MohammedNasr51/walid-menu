import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lockPageScroll, resetScrollLocksForTest } from "./scrollLock";

type FakeStyle = {
  overflow: string;
  overscrollBehavior: string;
};

describe("lockPageScroll", () => {
  let rootStyle: FakeStyle;
  let bodyStyle: FakeStyle;
  let originalDocument: typeof globalThis.document | undefined;

  beforeEach(() => {
    originalDocument = globalThis.document;
    rootStyle = { overflow: "", overscrollBehavior: "" };
    bodyStyle = { overflow: "", overscrollBehavior: "" };
    (globalThis as unknown as { document: unknown }).document = {
      documentElement: { style: rootStyle },
      body: { style: bodyStyle },
    };
  });

  afterEach(() => {
    resetScrollLocksForTest();
    if (originalDocument === undefined) {
      delete (globalThis as unknown as { document?: unknown }).document;
    } else {
      (globalThis as unknown as { document: unknown }).document = originalDocument;
    }
  });

  it("handles CartDrawer -> ProductModal -> CartDrawer -> Menu without leaving overflow stuck hidden", () => {
    // 1. Cart opens
    const unlockCart1 = lockPageScroll({ lockRoot: true, lockOverscroll: true });
    expect(rootStyle.overflow).toBe("hidden");
    expect(bodyStyle.overflow).toBe("hidden");
    expect(rootStyle.overscrollBehavior).toBe("none");
    expect(bodyStyle.overscrollBehavior).toBe("none");

    // 2. ProductModal opens from cart BEFORE CartDrawer cleans up
    const unlockProduct = lockPageScroll({ lockRoot: true });
    expect(rootStyle.overflow).toBe("hidden");
    expect(bodyStyle.overflow).toBe("hidden");

    // 3. CartDrawer closes while ProductModal is still open
    unlockCart1();
    expect(rootStyle.overflow).toBe("hidden");
    expect(bodyStyle.overflow).toBe("hidden");
    expect(rootStyle.overscrollBehavior).toBe("");
    expect(bodyStyle.overscrollBehavior).toBe("");

    // 4. ProductModal closes (navigating back to cart)
    unlockProduct();
    expect(rootStyle.overflow).toBe("");
    expect(bodyStyle.overflow).toBe("");

    // 5. CartDrawer opens again
    const unlockCart2 = lockPageScroll({ lockRoot: true, lockOverscroll: true });
    expect(rootStyle.overflow).toBe("hidden");
    expect(bodyStyle.overflow).toBe("hidden");

    // 6. CartDrawer closes back to menu — scroll must be fully restored
    unlockCart2();
    expect(rootStyle.overflow).toBe("");
    expect(bodyStyle.overflow).toBe("");
    expect(rootStyle.overscrollBehavior).toBe("");
    expect(bodyStyle.overscrollBehavior).toBe("");
  });

  it("is idempotent if unlock is called multiple times", () => {
    const unlockA = lockPageScroll({ lockRoot: true });
    const unlockB = lockPageScroll();

    unlockA();
    unlockA();
    expect(bodyStyle.overflow).toBe("hidden");
    expect(rootStyle.overflow).toBe("");

    unlockB();
    expect(bodyStyle.overflow).toBe("");
    expect(rootStyle.overflow).toBe("");
  });

  it("preserves any pre-existing inline styles when all locks release", () => {
    bodyStyle.overflow = "clip";
    rootStyle.overscrollBehavior = "contain";

    const unlock = lockPageScroll({ lockRoot: true, lockOverscroll: true });
    expect(bodyStyle.overflow).toBe("hidden");
    expect(rootStyle.overscrollBehavior).toBe("none");

    unlock();
    expect(bodyStyle.overflow).toBe("clip");
    expect(rootStyle.overscrollBehavior).toBe("contain");
  });
});
