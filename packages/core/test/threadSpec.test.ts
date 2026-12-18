// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    formatThreadMemory,
    METRIC_SIZES,
    parseThreadMemory,
    pitchesOf,
    pitchRange,
    recognizeMetric,
    rememberedThread,
    THREAD_CLEARANCE,
    tapDrill,
} from "../src";

const M8 = METRIC_SIZES.find((m) => m.size === "M8")!;

describe("recognizing a thread size", () => {
    test.each([
        [8, true, "M8", "nominal"],
        [8, false, "M8", "nominal"],
        [7.9, false, "M8", "nominal"],
        [6.8, true, "M8", "tapDrill"],
        [7, true, "M8", "tapDrill"],
        [9, true, "M8", "clearance"],
        [3, true, "M3", "nominal"],
        [10.2, true, "M10", "nominal"],
        [11, false, "M10", "nearest"],
    ])("a %f mm %s face is %s (%s)", (diameter, inside, size, how) => {
        const found = recognizeMetric(diameter, inside);
        expect(found.metric.size).toBe(size);
        expect(found.how).toBe(how);
    });

    test("pitches start with the coarse one and the tap drill is d − P", () => {
        expect(pitchesOf(M8)).toEqual([1.25, 1, 0.75]);
        expect(tapDrill(M8)).toBe(6.75);
        expect(tapDrill(M8, 1)).toBe(7);
        expect(pitchRange(M8)).toEqual({ min: 0.2, max: 2 });
    });
});

describe("remembering pitches", () => {
    test("parses and formats the memory text", () => {
        const memory = parseThreadMemory("M8=1|0.25;M10=1.25|0.2;bad;M4=x|1");
        expect(memory).toEqual({ M8: { pitch: 1, clearance: 0.25 }, M10: { pitch: 1.25, clearance: 0.2 } });
        expect(parseThreadMemory(formatThreadMemory(memory))).toEqual(memory);
        expect(parseThreadMemory(undefined)).toEqual({});
    });

    test("the project wins over other projects, which win over the standard", () => {
        const project = { M8: { pitch: 1, clearance: 0.3 } };
        const everywhere = { M8: { pitch: 0.75, clearance: 0.2 }, M10: { pitch: 1, clearance: 0.1 } };
        expect(rememberedThread(M8, project, everywhere)).toEqual({ pitch: 1, clearance: 0.3 });
        expect(rememberedThread(M8, {}, everywhere).pitch).toBe(0.75);
        const M10 = METRIC_SIZES.find((m) => m.size === "M10")!;
        expect(rememberedThread(M10, project, everywhere).pitch).toBe(1);
        expect(rememberedThread(M10, {}, {})).toEqual({ pitch: 1.5, clearance: THREAD_CLEARANCE });
    });
});
