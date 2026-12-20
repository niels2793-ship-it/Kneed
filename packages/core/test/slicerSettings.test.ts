// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    allSlicerSettings,
    DEFAULT_PRINT_SETTINGS,
    dropOverruledOverrides,
    normalizeSlicerValue,
    PRINTER_OVERRIDE_KEYS,
    panelProcessValues,
    profileValue,
    type SlicerSetting,
    slicerOverrides,
} from "../src";

const setting = (key: string): SlicerSetting => {
    const found = allSlicerSettings().find((x) => x.key === key);
    if (!found) throw new Error(`no setting ${key}`);
    return found;
};

describe("the slicer settings list", () => {
    test("names every key once", () => {
        const keys = allSlicerSettings().map((x) => x.key);
        expect(new Set(keys).size).toBe(keys.length);
        expect(keys.length).toBeGreaterThan(300);
    });

    test("never offers a key that runs a program or holds G-code", () => {
        const keys = allSlicerSettings().flatMap((x) => [x.key, ...(x.also ?? [])]);
        expect(keys.filter((key) => key.includes("gcode_") || key.endsWith("_gcode"))).toEqual([
            "gcode_label_objects",
            "gcode_comments",
            "gcode_add_line_number",
        ]);
        expect(keys).not.toContain("post_process");
    });

    test("the printer tab offers exactly the keys the Rust side lets through, all in the K2 profile", () => {
        const { readFileSync } = require("node:fs") as typeof import("node:fs");
        const rust = readFileSync("src-tauri/src/slicer.rs", "utf8");
        const list = rust.slice(
            rust.indexOf("const PRINTER_KEYS"),
            rust.indexOf("];", rust.indexOf("const PRINTER_KEYS")),
        );
        const allowed = [...list.matchAll(/^\s+"([a-z_]+)",$/gm)].map((match) => match[1]);
        expect([...PRINTER_OVERRIDE_KEYS].sort()).toEqual(allowed.sort());

        const profile = JSON.parse(
            readFileSync("src-tauri/resources/profiles/machine/Creality K2 0.4 nozzle.json", "utf8"),
        );
        expect(PRINTER_OVERRIDE_KEYS.filter((key) => !(key in profile))).toEqual([]);
        expect(slicerOverrides({ z_hop: "0,6", retraction_length: "x" }, "printer")).toEqual({
            z_hop: "0.6",
        });
    });

    test("every choice has options and nothing else does", () => {
        for (const item of allSlicerSettings()) {
            expect(item.options !== undefined).toBe(item.kind === "choice");
        }
    });
});

describe("normalizeSlicerValue", () => {
    test.each([
        ["layer_height", "0,2", "0.2"],
        ["layer_height", "abc", undefined],
        ["sparse_infill_density", "25", "25%"],
        ["sparse_infill_density", "25%", "25%"],
        ["line_width", "105%", "105%"],
        ["line_width", "0.45", "0.45"],
        ["enable_support", "1", "1"],
        ["enable_support", "yes", undefined],
        ["seam_position", "back", "back"],
        ["seam_position", "front", undefined],
    ])("%s typed as %s is written as %s", (key, typed, written) => {
        expect(normalizeSlicerValue(setting(key), typed)).toBe(written);
    });
});

describe("slicerOverrides", () => {
    test("keeps valid values of the asked profile and drops the rest", () => {
        const stored = {
            outer_wall_speed: "120",
            nozzle_temperature: "215",
            post_process: "x",
            layer_height: "thin",
        };
        expect(slicerOverrides(stored, "process")).toEqual({ outer_wall_speed: "120" });
        expect(slicerOverrides(stored, "filament")).toEqual({ nozzle_temperature: "215" });
    });

    test("writes the bed temperature for every plate type", () => {
        expect(slicerOverrides({ hot_plate_temp: "60" }, "filament")).toEqual({
            hot_plate_temp: "60",
            cool_plate_temp: "60",
            eng_plate_temp: "60",
            textured_plate_temp: "60",
        });
    });
});

describe("the panel and the window together", () => {
    test("the panel's controls decide the value in force", () => {
        const values = panelProcessValues({
            ...DEFAULT_PRINT_SETTINGS,
            infillPercent: 30,
            brim: true,
            walls: 4,
        });
        expect(values).toMatchObject({
            sparse_infill_density: "30%",
            brim_type: "outer_only",
            wall_loops: "4",
            enable_support: "0",
        });
        expect(values["seam_position"]).toBeUndefined();
    });

    test("a panel control touched later overrules the window's value for it only", () => {
        const previous = {
            ...DEFAULT_PRINT_SETTINGS,
            processOverrides: { brim_type: "brim_ears", outer_wall_speed: "100" },
        };
        const unchanged = dropOverruledOverrides(previous, { ...previous, ironing: false });
        expect(unchanged.processOverrides).toEqual({ brim_type: "brim_ears", outer_wall_speed: "100" });
        const ticked = dropOverruledOverrides(previous, { ...previous, brim: true });
        expect(ticked.processOverrides).toEqual({ outer_wall_speed: "100" });
    });
});

describe("profileValue", () => {
    test("reads text and the first of a per-slot list", () => {
        const profile = { layer_height: " 0.2 ", nozzle_temperature: ["220", "230"], layers: 3 };
        expect(profileValue(profile, "layer_height")).toBe("0.2");
        expect(profileValue(profile, "nozzle_temperature")).toBe("220");
        expect(profileValue(profile, "layers")).toBeUndefined();
        expect(profileValue(undefined, "layer_height")).toBeUndefined();
    });
});
