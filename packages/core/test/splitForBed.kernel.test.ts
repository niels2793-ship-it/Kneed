// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { Plane } from "../src";
import { SPLIT_GAP, splitPlan, splitShape } from "../src/print/splitForBed";

let factory: ShapeFactory;
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../wasm/lib/chili-wasm.wasm")),
    });
    factory = new ShapeFactory();
});

describe("split for the bed", () => {
    test.each([
        [[100, 50, 20], 250, undefined],
        [[300, 50, 20], 250, { axis: 0, pieces: 2 }],
        [[50, 600, 20], 250, { axis: 1, pieces: 3 }],
        [[50, 50, 500], 250, { axis: 2, pieces: 2 }],
        [[250, 50, 20], 250, undefined],
    ] as const)("plan for %j within %i", (size, max, expected) => {
        expect(splitPlan(size, max)).toEqual(expected);
    });

    test("cuts a 300 mm bar into two 150 mm pieces with a gap between them", () => {
        const bar = factory.box(Plane.XY, 300, 40, 10).value;
        const pieces = splitShape(factory, bar, { axis: 0, pieces: 2 });
        expect(pieces.isOk).toBe(true);
        const boxes = pieces.value.map((piece) => piece.boundingBox());
        expect(boxes[0].max.x - boxes[0].min.x).toBeCloseTo(150, 0);
        expect(boxes[1].max.x - boxes[1].min.x).toBeCloseTo(150, 0);
        expect(boxes[1].min.x - boxes[0].max.x).toBeCloseTo(SPLIT_GAP, 0);
        expect(boxes[0].max.y - boxes[0].min.y).toBeCloseTo(40, 0);
    });
});
