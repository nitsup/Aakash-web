// @vitest-environment jsdom

import { createElement } from "react";
import { render } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import HomePage from "@/app/page";

describe("public homepage accessibility", () => {
  it("has no axe-core accessibility violations", async () => {
    document.documentElement.lang = "en";
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: () => null,
    });
    const { container } = render(createElement(HomePage));
    const results = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });

    expect(results.violations).toEqual([]);
  });
});
