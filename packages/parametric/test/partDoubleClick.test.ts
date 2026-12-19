// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type INode, Plane, VisualNode } from "@chili3d/core";
import { createMockApplication, TestDocument } from "@chili3d/core/test-utils";
import { SketchNode, selectWholePart } from "../src/sketch";

describe("double-clicking a part in the viewport", () => {
    test("picks the whole part and lets go of its faces and edges", () => {
        const setSelectedNodes = rs.fn((_nodes: INode[], _toggle: boolean) => 1);
        const setSelectedShapes = rs.fn((_shapes: unknown[], _state: number, _toggle: boolean) => 0);
        const part = Object.create(VisualNode.prototype) as VisualNode;
        Object.defineProperty(part, "document", {
            value: { selection: { setSelectedNodes, setSelectedShapes } },
        });

        expect(selectWholePart(part)).toBe(true);

        expect(setSelectedShapes.mock.calls[0][0]).toEqual([]);
        expect(setSelectedNodes.mock.calls[0]).toEqual([[part], false]);
    });

    test("leaves a sketch to its own editing session", () => {
        const doc = new TestDocument({ application: createMockApplication() });
        const sketch = new SketchNode({ document: doc, plane: Plane.XY, data: { entities: [] } as never });
        expect(selectWholePart(sketch)).toBe(false);
    });

    test("ignores what is not a part", () => {
        expect(selectWholePart({})).toBe(false);
    });
});
