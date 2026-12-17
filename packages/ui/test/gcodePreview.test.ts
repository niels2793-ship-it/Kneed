// Part of the Kneed project, under the AGPL-3.0 License.

import { Color, type LineSegments, type Mesh } from "three";
import { FEATURE_KINDS, type GcodeLayer } from "../src/print/gcode";
import {
    bedObject,
    FEATURE_COLORS,
    featureStats,
    kindsIn,
    printedBounds,
    strandInstances,
    visibleLines,
} from "../src/print/gcodePreview";

const kind = (name: (typeof FEATURE_KINDS)[number]) => FEATURE_KINDS.indexOf(name);

const layers: GcodeLayer[] = [
    {
        z: 0.2,
        segments: new Float32Array([0, 0, 0.2, 1, 0, 0.2, 1, 0, 0.2, 1, 1, 0.2]),
        kinds: new Uint8Array([kind("outerWall"), kind("support")]),
        filament: new Float32Array([kind("outerWall"), kind("support")].length),
        seconds: new Float32Array([kind("outerWall"), kind("support")].length),
    },
    {
        z: 0.4,
        segments: new Float32Array([0, 0, 0.4, 2, 0, 0.4]),
        kinds: new Uint8Array([kind("infill")]),
        filament: new Float32Array([kind("infill")].length),
        seconds: new Float32Array([kind("infill")].length),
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
                filament: new Float32Array([kind("other")].length),
                seconds: new Float32Array([kind("other")].length),
            },
        ];
        const { min, max } = printedBounds(withPurge);
        expect([min.x, max.x]).toEqual([0, 2]);
        const onlyPurge = printedBounds(withPurge.slice(2));
        expect(onlyPurge.max.x).toBe(200);
    });

    test("turns each visible move into a strand on its layer", () => {
        const { matrices, colors, layerEnds } = strandInstances(layers, new Set());
        expect(layerEnds).toEqual([2, 3]);
        // first move: (0,0)→(1,0) at z 0.2, a 0.2 high strand along x, its middle at x 0.5
        expect(Array.from(matrices.slice(0, 16)).map((v) => Math.round(v * 1000) / 1000)).toEqual([
            1.45, 0, 0, 0, -0, 0.45, 0, 0, 0, 0, 0.2, 0, 0.5, 0, 0.1, 1,
        ]);
        // second move runs along y: the long axis turns with it
        expect(matrices[16 + 1]).toBeCloseTo(1.45, 5);
        expect(matrices[16 + 4]).toBeCloseTo(-0.45, 5);
        expect(colors.length).toBe(9);
        const { ends } = strandInstances(layers, new Set());
        expect(Array.from(ends.slice(3, 6)).map((v) => Math.round(v * 10) / 10)).toEqual([1, 1, 0.2]);
    });

    test("leaves hidden kinds out of the strands and the layer counts", () => {
        const { layerEnds } = strandInstances(layers, new Set(["support"]));
        expect(layerEnds).toEqual([1, 2]);
    });

    test("states each kind's share of the time and its grams", () => {
        const two: GcodeLayer[] = [
            {
                z: 0.2,
                segments: new Float32Array(12),
                kinds: new Uint8Array([kind("outerWall"), kind("infill")]),
                filament: new Float32Array([1000, 0]),
                seconds: new Float32Array([3, 1]),
            },
        ];
        const stats = featureStats(two);
        expect(stats.get("outerWall")).toMatch(/^75 % · 3 g$/);
        expect(stats.get("infill")).toMatch(/^25 % · 0 g$/);
    });

    test("draws the bed from its corner with a 10 mm grid", () => {
        const bed = bedObject({ width: 260, depth: 220 });
        const [plate, grid] = bed.children as [Mesh, LineSegments];
        plate.geometry.computeBoundingBox();
        const box = plate.geometry.boundingBox!;
        expect([box.min.x, box.min.y, box.max.x, box.max.y]).toEqual([0, 0, 260, 220]);
        // 27 lines across x (0..260) and 23 along y (0..220), two points each
        expect(grid.geometry.getAttribute("position").count).toBe((27 + 23) * 2);
    });
});
