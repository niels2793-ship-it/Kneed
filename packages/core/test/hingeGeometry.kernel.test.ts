// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { ShapeTypes } from "../src";
import { HINGE_CLEARANCE, hinge, hingePinRadius, hingeProblem } from "../src/print/hingeGeometry";

let factory: ShapeFactory;
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../wasm/lib/chili-wasm.wasm")),
    });
    factory = new ShapeFactory();
});

const base = { width: 40, leaf: 20, thickness: 3, knuckles: 5 };

describe("print-in-place hinge", () => {
    test.each([
        [{}, undefined],
        [{ width: 0 }, "positive"],
        [{ thickness: 2 }, "thickness"],
        [{ knuckles: 4 }, "knuckles"],
        [{ knuckles: 1 }, "knuckles"],
        [{ width: 8, knuckles: 5 }, "narrow"],
    ] as const)("problem for %j", (change, expected) => {
        expect(hingeProblem({ ...base, ...change })).toBe(expected);
    });

    test("builds two valid leaves that do not touch", () => {
        const built = hinge(factory, base);
        expect(built.isOk).toBe(true);
        const { a, b } = built.value;
        expect(a.checkShape()).toBe(true);
        expect(b.checkShape()).toBe(true);
        const boxA = a.boundingBox();
        const boxB = b.boundingBox();
        expect(boxA.min.y).toBeCloseTo(-20, 1);
        expect(boxB.max.y).toBeCloseTo(20, 1);
        expect(boxA.max.z).toBeCloseTo(6, 1);
        const overlap = factory.booleanCommon([a], [b]);
        const volume = overlap.isOk ? overlap.value.findSubShapes(ShapeTypes.solid).length : 0;
        expect(volume).toBe(0);
        expect(hingePinRadius(3)).toBeCloseTo(3 - 1.2 - HINGE_CLEARANCE);
    });
});
