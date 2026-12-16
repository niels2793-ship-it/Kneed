// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { createPlainNode, TestNode } from "@chili3d/core/test-utils";
import { isPickablePart } from "../../src/commands/clipboard";

describe("isPickablePart", () => {
    test("a visible part counts", () => {
        expect(isPickablePart(new TestNode())).toBe(true);
    });

    test("a sketch-like node (no move handles) does not", () => {
        class FlatNode extends TestNode {
            override get transformMode() {
                return "none" as const;
            }
        }
        expect(isPickablePart(new FlatNode())).toBe(false);
    });

    test("a node that is not a visual part does not", () => {
        expect(isPickablePart(createPlainNode())).toBe(false);
    });
});
