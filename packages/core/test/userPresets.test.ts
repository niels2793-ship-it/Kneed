// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    DEFAULT_PRINT_SETTINGS,
    deleteUserPreset,
    loadUserPresets,
    matchingPreset,
    type PrintSettings,
    presetChanges,
    saveUserPreset,
    USER_PRESETS_KEY,
} from "../src";

const strong: PrintSettings = {
    ...DEFAULT_PRINT_SETTINGS,
    process: "process/a.json",
    filament: "filament/petg.json",
    infillPercent: 40,
    walls: 4,
    supports: true,
    pricePerKg: 31,
    copies: 3,
    processOverrides: { outer_wall_speed: "80" },
    printerOverrides: { z_hop: "0.6" },
};

describe("own print profiles", () => {
    beforeEach(() => localStorage.removeItem(USER_PRESETS_KEY));

    test("a saved profile keeps the print choices and not the printer, price or copies", () => {
        const presets = saveUserPreset("  Sterk   PETG ", strong);

        expect(presets?.map((preset) => preset.name)).toEqual(["Sterk PETG"]);
        expect(loadUserPresets()[0].settings).toEqual({
            process: "process/a.json",
            filament: "filament/petg.json",
            infillPercent: 40,
            walls: 4,
            supports: true,
            processOverrides: { outer_wall_speed: "80" },
            printerOverrides: { z_hop: "0.6" },
        });
    });

    test("putting a profile in force clears what it does not hold", () => {
        const [preset] = saveUserPreset("Sterk", strong) ?? [];
        const current: PrintSettings = {
            ...DEFAULT_PRINT_SETTINGS,
            ironing: true,
            filamentOverrides: { a: "1" },
        };

        const next = { ...current, ...presetChanges(preset) };

        expect(next.ironing).toBeUndefined();
        expect(next.filamentOverrides).toBeUndefined();
        expect(next.brim).toBe(false);
        expect(next.walls).toBe(4);
        expect(next.printer).toBe(current.printer);
        expect(matchingPreset([preset], next)?.name).toBe("Sterk");
        expect(matchingPreset([preset], { ...next, walls: 5 })).toBeUndefined();
    });

    test("the same name replaces, an empty name is refused, and a profile can be removed", () => {
        saveUserPreset("Sterk", strong);
        saveUserPreset("sterk", { ...strong, walls: 6 });
        expect(saveUserPreset("   ", strong)).toBeUndefined();
        saveUserPreset("Anders", strong);

        expect(loadUserPresets().map((preset) => [preset.name, preset.settings.walls])).toEqual([
            ["Anders", 4],
            ["sterk", 6],
        ]);
        expect(deleteUserPreset("sterk").map((preset) => preset.name)).toEqual(["Anders"]);
    });

    test("a damaged store reads as no profiles", () => {
        localStorage.setItem(USER_PRESETS_KEY, '{"name":1}');
        expect(loadUserPresets()).toEqual([]);
        localStorage.setItem(
            USER_PRESETS_KEY,
            '[{"name":"x"},{"name":"Goed","settings":{"walls":3,"copies":9}}]',
        );
        expect(loadUserPresets()).toEqual([{ name: "Goed", settings: { walls: 3 } }]);
    });
});
