// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { XYZ } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { alignmentGuide } from "../../src/sketch/alignmentGuides";
import { dashes } from "../../src/sketch/commands/sketchPointSnapEventHandler";

describe("alignmentGuide", () => {
    const corner: [number, number] = [30, 20];

    test("a probe straight below a point moves onto its u, guided from that point", () => {
        expect(alignmentGuide([corner], [30.4, -5], 1)).toEqual({ position: [30, -5], sources: [[30, 20]] });
    });

    test("a probe beside a point moves onto its v", () => {
        expect(alignmentGuide([corner], [-12, 19.3], 1)).toEqual({
            position: [-12, 20],
            sources: [[30, 20]],
        });
    });

    test("in line with two points at once: both coordinates, two guides", () => {
        const guide = alignmentGuide(
            [
                [0, 20],
                [30, 0],
            ],
            [30.5, 19.5],
            1,
        );
        expect(guide).toEqual({
            position: [30, 20],
            sources: [
                [30, 0],
                [0, 20],
            ],
        });
    });

    test("out of reach, or on the point itself: no guide", () => {
        expect(alignmentGuide([corner], [35, 0], 1)).toBeUndefined();
        expect(alignmentGuide([corner], [30.2, 20.2], 1)).toBeUndefined();
    });

    test("of the points on one line, the nearest along it is the source", () => {
        const guide = alignmentGuide(
            [
                [30, 80],
                [30, 20],
            ],
            [30.2, 0],
            1,
        );
        expect(guide?.sources).toEqual([[30, 20]]);
    });

    test("the exact match wins over a closer point that is further off the line", () => {
        const guide = alignmentGuide(
            [
                [30.9, 2],
                [30, 50],
            ],
            [30, 0],
            1,
        );
        expect(guide?.sources).toEqual([[30, 50]]);
    });

    test("a locked coordinate stays where the tracking axis holds it", () => {
        // riding a horizontal axis at v = 5: only u may line up
        expect(alignmentGuide([corner, [0, 5.5]], [29.6, 5], 1, "v")).toEqual({
            position: [30, 5],
            sources: [[30, 20]],
        });
        expect(alignmentGuide([[0, 5.5]], [29.6, 5], 1, "v")).toBeUndefined();
    });
});

describe("dashes", () => {
    test("cuts a line into dashes, the last one stopping at the end", () => {
        const out = dashes(new XYZ(0, 0, 0), new XYZ(10, 0, 0), 3, 1);
        expect(Array.from(out)).toEqual([0, 0, 0, 3, 0, 0, 4, 0, 0, 7, 0, 0, 8, 0, 0, 10, 0, 0]);
    });

    test("nothing for a line of no length", () => {
        expect(dashes(new XYZ(1, 1, 0), new XYZ(1, 1, 0), 3, 1)).toHaveLength(0);
    });
});
