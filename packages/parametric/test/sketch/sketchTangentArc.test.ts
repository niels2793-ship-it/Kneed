// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { curveEndAt, tangentArc } from "../../src/sketch/commands/sketchTangentArc";
import type { SketchEntityData } from "../../src/sketch/sketchModel";

describe("tangentArc", () => {
    test("leaving east and ending up-left turns counter-clockwise around a centre above", () => {
        const arc = tangentArc([0, 0], [1, 0], [0, 20])!;
        expect(arc.startsAtStart).toBe(true);
        expect(arc.params[0]).toBeCloseTo(0);
        expect(arc.params[1]).toBeCloseTo(10);
    });

    test("ending below turns clockwise, so the arc's own start is the far end", () => {
        const arc = tangentArc([0, 0], [1, 0], [0, -20])!;
        expect(arc.startsAtStart).toBe(false);
        expect(arc.params.slice(2)).toEqual([0, -20, 0, 0]);
        expect(arc.params[1]).toBeCloseTo(-10);
    });

    test("an end straight ahead has no tangent arc", () => {
        expect(tangentArc([0, 0], [1, 0], [30, 0])).toBeUndefined();
    });
});

describe("curveEndAt", () => {
    const line: SketchEntityData = { id: 1, type: "line", params: [0, 0, 10, 0] } as SketchEntityData;

    test("finds the line end under the point with the direction it runs on in", () => {
        const end = curveEndAt([line], [10.01, 0], 0.1)!;
        expect(end.ref).toEqual({ entityId: 1, pointIndex: 1 });
        expect(end.direction).toEqual([1, 0]);
        const start = curveEndAt([line], [0, 0], 0.1)!;
        expect(start.direction[0]).toBe(-1);
        expect(start.direction[1]).toBeCloseTo(0);
    });

    test("nothing within the tolerance is no end", () => {
        expect(curveEndAt([line], [5, 0], 0.1)).toBeUndefined();
    });
});
