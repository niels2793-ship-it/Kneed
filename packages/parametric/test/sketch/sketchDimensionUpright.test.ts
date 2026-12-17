// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Plane } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { SketchEditor } from "../../src/sketch/editor/sketchEditor";
import { ConstraintKind } from "../../src/sketch/sketchModel";
import { SketchNode } from "../../src/sketch/sketchNode";
import { badgeView as setup } from "./_helpers/sketchBadges";
import "./setup";

describe("sketch dimension labels", () => {
    test("the value of a vertical dimension reads straight, beside its line", () => {
        const { doc, restoreFactory } = setup();
        try {
            const node = new SketchNode({ document: doc, plane: Plane.XY });
            const editor = SketchEditor.enter(node);
            editor.solver.addLine(0, 0, 0, 100);
            const dimension = editor.solver.addConstraint({
                kind: ConstraintKind.P2PDistance,
                refs: [
                    { entityId: 1, pointIndex: 0 },
                    { entityId: 1, pointIndex: 1 },
                ],
                datum: 100,
            });
            editor.dimensionAnchors.set(dimension, { kind: "offset", offset: 30 });
            editor.solve(true);
            // the dimension line runs at u = -30: an upright "100" spreads sideways away from it,
            // where text laid along the line would be a narrow column beside it
            expect(editor.annotations.labelAt(-90, 50)).toBe(dimension);
            expect(editor.annotations.labelAt(-40, 80)).toBeUndefined();
            expect(editor.annotations.labelAt(-10, 50)).toBeUndefined();
            editor.exit();
        } finally {
            restoreFactory();
        }
    });
});
