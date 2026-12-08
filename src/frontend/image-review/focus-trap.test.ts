import { describe, expect, it } from "bun:test";
import { trapFocusWithin } from "./focus-trap.js";

describe("trapFocusWithin", () => {
  it("ignores non-Tab keys even when focused on the last element", () => {
    let focusedTarget: string | null = null;
    let prevented = false;
    const first = {
      hidden: false,
      closest: () => null,
      getClientRects: () => [{}],
      focus: () => {
        focusedTarget = "first";
      },
    };
    const last = {
      hidden: false,
      closest: () => null,
      getClientRects: () => [{}],
      focus: () => {
        focusedTarget = "last";
      },
    };
    const container = {
      querySelectorAll: () => [first, last],
    } as unknown as ParentNode;

    for (const key of ["Enter", " ", "ArrowDown", "ArrowUp"]) {
      prevented = false;
      focusedTarget = null;
      trapFocusWithin(
        container,
        {
          key,
          shiftKey: false,
          preventDefault: () => {
            prevented = true;
          },
        } as unknown as KeyboardEvent,
        last as unknown as Element,
      );
      expect(prevented).toBe(false);
      expect(focusedTarget).toBeNull();
    }

    prevented = false;
    trapFocusWithin(
      container,
      {
        key: "Tab",
        shiftKey: false,
        preventDefault: () => {
          prevented = true;
        },
      } as unknown as KeyboardEvent,
      last as unknown as Element,
    );
    expect(prevented).toBe(true);
    expect(focusedTarget as string | null).toBe("first");
  });
});
