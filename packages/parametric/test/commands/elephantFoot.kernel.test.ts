// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { Matrix4, Plane, ShapeTypes, XYZ } from "@chili3d/core";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { bottomEdgeIndexes, elephantFootSize } from "../../src/commands/elephantFootCommand";

let factory: ShapeFactory;
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../../wasm/lib/chili-wasm.wasm")),
    });
    factory = new ShapeFactory();
});

describe("elephant foot", () => {
    test("finds the four rim edges of a block on the bed and bevels them", () => {
        const block = factory.box(Plane.XY, 20, 10, 5).value;
        const indexes = bottomEdgeIndexes(block, Matrix4.identity());
        expect(indexes).toHaveLength(4);
        const bevelled = factory.chamfer(block, indexes, 0.5);
        expect(bevelled.isOk).toBe(true);
        const box = bevelled.value.boundingBox();
        expect(box.max.x - box.min.x).toBeCloseTo(20);
        expect(box.max.z - box.min.z).toBeCloseTo(5);
    });

    test("uses the world placement: a block turned on its side has another rim on the bed", () => {
        const block = factory.box(Plane.XY, 20, 10, 5).value;
        const turned = Matrix4.fromAxisRad(XYZ.zero, XYZ.unitX, Math.PI / 2);
        const indexes = bottomEdgeIndexes(block, turned);
        expect(indexes).toHaveLength(4);
        expect(indexes).not.toEqual(bottomEdgeIndexes(block, Matrix4.identity()));
    });

    test.each([
        ["0,5", 0.5],
        ["0.3", 0.3],
        ["0", undefined],
        ["6", undefined],
        ["abc", undefined],
    ])("size %s", (text, expected) => {
        expect(elephantFootSize(text)).toBe(expected);
    });
});
