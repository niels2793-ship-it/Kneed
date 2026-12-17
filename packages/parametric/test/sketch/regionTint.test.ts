// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, rs, test } from "@rstest/core";
import { RegionTint } from "../../src/sketch/editor/regionTint";
import type { SketchNode } from "../../src/sketch/sketchNode";

function fakeNode() {
    const context = {
        displayMesh: rs.fn((_d: unknown, _o: unknown) => 7),
        removeMesh: rs.fn((_id: number) => {}),
    };
    const visual = { context, update: rs.fn(() => {}) };
    // no shape: the sketch has no closed region to tint
    const node = { document: { visual }, shape: { isOk: false, error: "none" } } as unknown as SketchNode;
    return { node, context, visual };
}

describe("RegionTint", () => {
    test("a sketch without a closed region draws no tint", () => {
        const { node, context, visual } = fakeNode();
        const tint = new RegionTint(node);
        tint.update();
        expect(context.displayMesh).not.toHaveBeenCalled();
        expect(visual.update).toHaveBeenCalled();
    });

    test("waits for the sketch to stop changing, and draws nothing once disposed", () => {
        rs.useFakeTimers();
        try {
            const { node, visual } = fakeNode();
            const tint = new RegionTint(node);
            tint.schedule();
            tint.schedule();
            expect(visual.update).not.toHaveBeenCalled();
            rs.advanceTimersByTime(200);
            expect(visual.update).toHaveBeenCalledTimes(1);

            tint.schedule();
            tint.dispose();
            rs.advanceTimersByTime(200);
            // only dispose's own redraw: the pending update never ran
            expect(visual.update).toHaveBeenCalledTimes(2);
        } finally {
            rs.useRealTimers();
        }
    });
});
