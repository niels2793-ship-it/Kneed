// Part of the Kneed project, under the AGPL-3.0 License.

import { Color } from "three";
import { FEATURE_KINDS, type GcodeLayer } from "../src/print/gcode";
import { FEATURE_COLORS, kindsIn, printedBounds, visibleLines } from "../src/print/gcodePreview";

const kind = (name: (typeof FEATURE_KINDS)[number]) => FEATURE_KINDS.indexOf(name);

const layers: GcodeLayer[] = [
    {
        z: 0.2,
        segments: new Float32Array([0, 0, 0.2, 1, 0, 0.2, 1, 0, 0.2, 1, 1, 0.2]),
        kinds: new Uint8Array([kind("outerWall"), kind("support")]),
    },
    {
        z: 0.4,
        segments: new Float32Array([0, 0, 0.4, 2, 0, 0.4]),
        kinds: new Uint8Array([kind("infill")]),
    },
];

describe("gcodePreview", () => {
    test("lists the kinds in use in legend order", () => {
        expect(kindsIn(layers)).toEqual(["outerWall", "infill", "support"]);
    });

    test("colours each segment by its kind", () => {
        const { positions, colors } = visibleLines(layers, new Set());
        expect(positions.length).toBe(18);
        const wall = new Color(FEATURE_COLORS.outerWall);
        expect(Array.from(colors.slice(0, 3))).toEqual([wall.r, wall.g, wall.b].map(Math.fround));
        const support = new Color(FEATURE_COLORS.support);
        expect(colors[6]).toBeCloseTo(support.r, 5);
    });

    test("leaves hidden kinds out", () => {
        const { positions, colors } = visibleLines(layers, new Set(["support"]));
        expect(Array.from(positions)).toEqual(
            Array.from(new Float32Array([0, 0, 0.2, 1, 0, 0.2, 0, 0, 0.4, 2, 0, 0.4])),
        );
        expect(colors.length).toBe(positions.length);
    });

    test("frames the model, not the purge line", () => {
        const withPurge: GcodeLayer[] = [
            ...layers,
            {
                z: 0.2,
                segments: new Float32Array([-50, -50, 0.2, 200, -50, 0.2]),
                kinds: new Uint8Array([kind("other")]),
            },
        ];
        const { min, max } = printedBounds(withPurge);
        expect([min.x, max.x]).toEqual([0, 2]);
        const onlyPurge = printedBounds(withPurge.slice(2));
        expect(onlyPurge.max.x).toBe(200);
    });
});
