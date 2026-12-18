// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { Plane, XYZ } from "../src";
import { DEFAULT_FITS, formatFits, growPart, parseFits } from "../src/print/fit";

let f: ShapeFactory;
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../wasm/lib/chili-wasm.wasm")),
    });
    f = new ShapeFactory();
});

describe("fits", () => {
    test("keeps the user's own clearances and the defaults for the rest", () => {
        expect(parseFits(null)).toEqual(DEFAULT_FITS);
        const own = parseFits("press=0.15;loose=9;x=1;slide=abc");
        expect(own).toEqual({ press: 0.15, slide: 0.2, loose: 0.3 });
        expect(parseFits(formatFits({ press: 0.05, slide: 0.25, loose: 0.4 }))).toEqual({
            press: 0.05,
            slide: 0.25,
            loose: 0.4,
        });
    });

    test("grows a block and a pin by the clearance on every face", () => {
        const block = growPart(f, f.box(Plane.XY, 10, 20, 5).value, 0.2).value;
        expect(block.exact).toBe(true);
        expect(block.shape.volume()).toBeCloseTo(10.4 * 20.4 * 5.4, 1);
        const pin = growPart(f, f.cylinder(XYZ.unitZ, XYZ.zero, 4, 10).value, 0.2).value;
        expect(pin.shape.volume()).toBeCloseTo(Math.PI * 4.2 ** 2 * 10.4, 1);
    }, 60_000);

    test("a part the kernel cannot offset still gets its room along the axes", () => {
        const rounded = f.fillet(f.box(Plane.XY, 10, 20, 5).value, [0, 1, 2, 3], 1).value;
        const grown = growPart(f, rounded, 0.3).value;
        expect(grown.exact).toBe(false);
        const box = grown.shape.boundingBox();
        expect(box.max.x - box.min.x).toBeCloseTo(10.6, 3);
        expect(box.max.z - box.min.z).toBeCloseTo(5.6, 3);
        expect(grown.shape.volume()).toBeGreaterThan(rounded.volume());
    }, 60_000);

    test("a hole cut with the grown pin leaves the pin its room", () => {
        const plate = f.box(
            new Plane({ origin: new XYZ(-10, -10, 0), normal: XYZ.unitZ, xvec: XYZ.unitX }),
            20,
            20,
            5,
        ).value;
        const pin = f.cylinder(XYZ.unitZ, new XYZ(0, 0, -1), 4, 10).value;
        const cut = f.booleanCut([plate], [growPart(f, pin, 0.2).value.shape]).value;
        expect(cut.volume()).toBeCloseTo(20 * 20 * 5 - Math.PI * 4.2 ** 2 * 5, 1);
    }, 60_000);
});
