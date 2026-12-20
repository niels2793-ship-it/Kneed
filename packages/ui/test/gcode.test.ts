// Part of the Kneed project, under the AGPL-3.0 License.

import {
    arcPoints,
    FEATURE_KINDS,
    featureOf,
    featureTotals,
    filamentGrams,
    PAUSE_MARK,
    parseGcode,
} from "../src/print/gcode";

describe("parseGcode", () => {
    test("groups extruding moves per layer and skips travel", () => {
        const layers = parseGcode(
            [
                "G90",
                "M82",
                "G1 Z0.2 F600",
                "G1 X10 Y0 E1",
                "G0 X20 Y5",
                "G1 X20 Y10 E2",
                "G1 Z0.4",
                "G1 X0 Y10 E3",
            ].join("\n"),
        );
        expect(layers.map((l) => l.z)).toEqual([0.2, 0.4]);
        const expected = [0, 0, 0.2, 10, 0, 0.2, 20, 5, 0.2, 20, 10, 0.2];
        Array.from(layers[0].segments).forEach((v, i) => expect(v).toBeCloseTo(expected[i], 5));
        expect(layers[0].segments.length).toBe(expected.length);
        expect(layers[1].segments.length).toBe(6);
    });

    test("handles relative extrusion, retractions and G92 resets", () => {
        const layers = parseGcode(
            ["M83", "G1 Z0.3", "G1 X5 E0.5", "G1 E-0.8", "G1 X6 E0.8", "G92 E0", "G1 X7 E0.1 ; comment"].join(
                "\n",
            ),
        );
        expect(layers).toHaveLength(1);
        // X5 extrudes, the retract does not move, X6 primes back (positive E), X7 extrudes.
        expect(layers[0].segments.length).toBe(18);
    });

    test("ignores comments and unknown codes", () => {
        expect(parseGcode("; only a comment\nM104 S200\nG28")).toEqual([]);
    });

    test("marks the layer a pause follows, not the z-hop before it", () => {
        const layers = parseGcode(
            [
                "M83",
                "G1 Z0.2",
                "G1 X5 E0.5",
                "G1 Z0.6 ; z-hop",
                `${PAUSE_MARK} op 0.2 mm`,
                "PAUSE",
                ";LAYER_CHANGE",
                "G1 Z0.4",
                "G1 X0 E0.5",
            ].join("\n"),
        );
        expect(layers.map((l) => [l.z, l.pauseAfter ?? false])).toEqual([
            [0.2, true],
            [0.4, false],
        ]);
    });
});

describe("parseGcode — features", () => {
    test("tags each segment with the feature above it", () => {
        const text = [
            "G90",
            "M83",
            "G1 Z0.2",
            ";TYPE:Outer wall",
            "G1 X10 E1",
            ";TYPE:Sparse infill",
            "G1 X20 E1",
            "; FEATURE: Support interface",
            "G1 X30 E1",
            ";TYPE:Prime tower",
            "G1 X40 E1",
        ].join("\n");
        const [layer] = parseGcode(text);
        expect(Array.from(layer.kinds).map((k) => FEATURE_KINDS[k])).toEqual([
            "outerWall",
            "infill",
            "support",
            "other",
        ]);
    });

    test.each([
        [";TYPE:Internal Bridge", "solid"],
        [";TYPE:Top surface", "top"],
        [";TYPE:Brim", "skirt"],
        [";TYPE:Inner wall", "innerWall"],
        ["; just a comment", undefined],
    ])("%s is %s", (line, kind) => {
        expect(featureOf(line)).toBe(kind);
    });
});

describe("parseGcode — arcs", () => {
    test("follows a G3 half circle instead of its chord", () => {
        const [layer] = parseGcode(
            ["G90", "M83", "G1 Z0.2", "G1 X10 Y0", "G3 X-10 Y0 I-10 J0 E2"].join("\n"),
        );
        const ys: number[] = [];
        for (let i = 4; i < layer.segments.length; i += 6) ys.push(layer.segments[i]);
        // counter-clockwise from (10,0) to (-10,0) round the origin goes over the top: y up to 10
        expect(Math.max(...ys)).toBeCloseTo(10, 0);
        expect(layer.kinds.length).toBe(layer.segments.length / 6);
        expect(layer.segments.length / 6).toBeGreaterThan(10);
    });

    test("a G2 goes the other way round", () => {
        const points = arcPoints([10, 0], [-10, 0], [0, 0], true);
        expect(Math.min(...points.map(([, y]) => y))).toBeCloseTo(-10, 0);
        expect(points.at(-1)).toEqual([-10, 0]);
    });

    test("start equal to end is a full circle", () => {
        const points = arcPoints([5, 0], [5, 0], [0, 0], false);
        expect(points.length).toBeGreaterThanOrEqual(36);
        expect(Math.max(...points.map(([x]) => -x))).toBeCloseTo(5, 0);
    });
});

describe("parseGcode — filament and time", () => {
    test("adds up filament and time per kind at the feed rate", () => {
        const layers = parseGcode(
            [
                "G90",
                "M83",
                "G1 Z0.2",
                ";TYPE:Outer wall",
                "G1 X10 E1 F600",
                ";TYPE:Sparse infill",
                "G1 X40 E3 F3600",
            ].join("\n"),
        );
        const totals = featureTotals(layers);
        const wall = totals[FEATURE_KINDS.indexOf("outerWall")];
        const infill = totals[FEATURE_KINDS.indexOf("infill")];
        expect(wall.filament).toBeCloseTo(1, 5);
        expect(wall.seconds).toBeCloseTo(1, 5); // 10 mm at 10 mm/s
        expect(infill.filament).toBeCloseTo(3, 5);
        expect(infill.seconds).toBeCloseTo(0.5, 5); // 30 mm at 60 mm/s
    });

    test("an arc spreads its filament over its pieces", () => {
        const [layer] = parseGcode(
            ["G90", "M83", "G1 Z0.2", "G1 X10 Y0", "G3 X-10 Y0 I-10 J0 E2"].join("\n"),
        );
        const sum = Array.from(layer.filament).reduce((a, b) => a + b, 0);
        expect(sum).toBeCloseTo(2, 4);
    });

    test("a metre of 1.75 mm PLA weighs about 3 g", () => {
        expect(filamentGrams(1000)).toBeCloseTo(2.98, 2);
    });

    test("remembers which filament slot prints each move", () => {
        const [layer] = parseGcode(
            ["M83", "G1 Z0.2", "G1 X10 E1", "T2", "G1 X20 E1", "T0", "G1 X30 E1"].join("\n"),
        );

        expect([...layer.tools]).toEqual([0, 2, 0]);
    });
});
