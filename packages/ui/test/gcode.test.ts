// Part of the Kneed project, under the AGPL-3.0 License.

import { FEATURE_KINDS, featureOf, PAUSE_MARK, parseGcode } from "../src/print/gcode";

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
