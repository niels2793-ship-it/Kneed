// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, test } from "@rstest/core";
import { addHotkeyRedirect, redirectHotkey } from "../src";

describe("hotkey redirect", () => {
    test("a mode can send a key to its own command, and stops when removed", () => {
        let inSketch = true;
        const remove = addHotkeyRedirect((c) =>
            inSketch && c === "create.rect" ? "sketch.rectangle" : undefined,
        );
        try {
            expect(redirectHotkey("create.rect")).toBe("sketch.rectangle");
            expect(redirectHotkey("create.line")).toBe("create.line");
            inSketch = false;
            expect(redirectHotkey("create.rect")).toBe("create.rect");
        } finally {
            remove();
        }
        inSketch = true;
        expect(redirectHotkey("create.rect")).toBe("create.rect");
    });
});
