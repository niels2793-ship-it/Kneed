// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    loadPrintSettings,
    PRINT_SETTINGS_EVENT,
    PRINT_SETTINGS_KEY,
    storeSliceSummary,
} from "@chili3d/core";
import { createMockApplication } from "@chili3d/core/test-utils";
import { rs } from "@rstest/core";
import { buildPrintTools } from "../src/tools/printTools";

function checkTool() {
    const tool = buildPrintTools().find((candidate) => candidate.name === "check_printability");
    if (!tool) throw new Error("check_printability is not registered");
    return tool;
}

describe("check_printability", () => {
    afterEach(() => {
        rs.unstubAllGlobals();
    });

    test("says so when no document is open", async () => {
        const app = createMockApplication();
        (app as unknown as { activeView: unknown }).activeView = undefined;
        rs.stubGlobal("app", app);

        const result = JSON.parse((await checkTool().handler({})) as string);

        expect(result.error).toBe("No document is open.");
    });
});

describe("set_print_settings", () => {
    const tool = () => {
        const found = buildPrintTools().find((candidate) => candidate.name === "set_print_settings");
        if (!found) throw new Error("set_print_settings is not registered");
        return found;
    };

    afterEach(() => localStorage.removeItem(PRINT_SETTINGS_KEY));

    test("changes only the given settings and tells an open panel", async () => {
        localStorage.setItem(PRINT_SETTINGS_KEY, JSON.stringify({ brim: true, infillPercent: 15 }));
        const heard = rs.fn();
        window.addEventListener(PRINT_SETTINGS_EVENT, heard);
        try {
            const result = JSON.parse(
                (await tool().handler({ material: "PETG", infillPercent: 140, supports: true })) as string,
            );

            expect(result.changed).toEqual(["material", "infillPercent", "supports"]);
            expect(heard).toHaveBeenCalledTimes(1);
            const stored = loadPrintSettings();
            expect(stored).toMatchObject({
                material: "PETG",
                infillPercent: 100,
                supports: true,
                brim: true,
            });
        } finally {
            window.removeEventListener(PRINT_SETTINGS_EVENT, heard);
        }
    });

    test("refuses a call that changes nothing", async () => {
        const result = JSON.parse((await tool().handler({ infillPercent: "lots" })) as string);

        expect(result.error).toMatch(/at least one/);
    });
});

describe("get_last_slice", () => {
    const tool = () => {
        const found = buildPrintTools().find((candidate) => candidate.name === "get_last_slice");
        if (!found) throw new Error("get_last_slice is not registered");
        return found;
    };

    afterEach(() => storeSliceSummary(undefined));

    test("says so before anything was sliced", async () => {
        const result = JSON.parse((await tool().handler({})) as string);

        expect(result.error).toMatch(/Nothing has been sliced/);
    });

    test("hands over what the panel stored", async () => {
        storeSliceSummary({
            printer: "Creality K2 0.4 nozzle",
            process: "0.20mm Standard",
            filament: "CR-PLA",
            infillPercent: 15,
            supports: false,
            printSeconds: 3600,
            filamentGrams: 12.5,
            slicedAt: "2026-12-15T20:00:00.000Z",
        });

        const result = JSON.parse((await tool().handler({})) as string);

        expect(result).toMatchObject({ printSeconds: 3600, filamentGrams: 12.5, filament: "CR-PLA" });
    });
});
