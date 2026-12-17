// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    FolderNode,
    type INode,
    loadPrintSettings,
    Material,
    PRINT_SETTINGS_EVENT,
    PRINT_SETTINGS_KEY,
    SLICE_DONE_EVENT,
    SLICE_REQUEST_EVENT,
    type SliceDone,
    storeSliceSummary,
    supportRoleOf,
} from "@chili3d/core";
import { createMockApplication, createMockDocument, TestDocument } from "@chili3d/core/test-utils";
import { rs } from "@rstest/core";
import { applySupportRole, buildPrintTools, offBed, profileDigest } from "../src/tools/printTools";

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

    test("sets the wall count, and 0 hands it back to the quality profile", async () => {
        await tool().handler({ walls: 4.4 });
        expect(loadPrintSettings().walls).toBe(4);
        await tool().handler({ walls: 0 });
        expect(loadPrintSettings().walls).toBeUndefined();
    });

    test("sets a known infill pattern, ignores an unknown one, and 'profile' clears it", async () => {
        await tool().handler({ infillPattern: "gyroid" });
        expect(loadPrintSettings().infillPattern).toBe("gyroid");
        await tool().handler({ infillPattern: "spaghetti", walls: 3 });
        expect(loadPrintSettings().infillPattern).toBe("gyroid");
        await tool().handler({ infillPattern: "profile" });
        expect(loadPrintSettings().infillPattern).toBeUndefined();
    });

    test("sets a known seam position and supports from the bed only; 'profile' clears the seam", async () => {
        await tool().handler({ seam: "back", supportsOnBedOnly: true });
        expect(loadPrintSettings()).toMatchObject({ seam: "back", supportsOnBedOnly: true });
        await tool().handler({ seam: "sideways" });
        expect(loadPrintSettings().seam).toBe("back");
        await tool().handler({ seam: "profile" });
        expect(loadPrintSettings().seam).toBeUndefined();
    });

    test("asks for a layer height in mm and ignores a nonsense one", async () => {
        const result = JSON.parse((await tool().handler({ layerHeight: 0.12 })) as string);
        expect(result.layerHeight).toBe(0.12);
        await tool().handler({ layerHeight: 12, walls: 3 });
        expect(loadPrintSettings().layerHeight).toBe(0.12);
    });

    test("turns ironing on", async () => {
        const result = JSON.parse((await tool().handler({ ironing: true })) as string);
        expect(result.ironing).toBe(true);
        expect(loadPrintSettings().ironing).toBe(true);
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

describe("slice_model", () => {
    const tool = () => {
        const found = buildPrintTools().find((candidate) => candidate.name === "slice_model");
        if (!found) throw new Error("slice_model is not registered");
        return found;
    };

    function openPanel(answer: () => SliceDone) {
        const panel = document.createElement("kneed-print-panel");
        document.body.append(panel);
        const onRequest = () => window.dispatchEvent(new CustomEvent(SLICE_DONE_EVENT, { detail: answer() }));
        window.addEventListener(SLICE_REQUEST_EVENT, onRequest);
        return () => {
            panel.remove();
            window.removeEventListener(SLICE_REQUEST_EVENT, onRequest);
            storeSliceSummary(undefined);
        };
    }

    test("asks the open panel to slice and returns its result", async () => {
        const close = openPanel(() => {
            storeSliceSummary({
                printer: "K2",
                process: "Standard",
                filament: "CR-PLA",
                infillPercent: 15,
                supports: false,
                printSeconds: 600,
                slicedAt: "2026-12-15T20:00:00.000Z",
            });
            return {};
        });
        try {
            const result = JSON.parse((await tool().handler({})) as string);

            expect(result.printSeconds).toBe(600);
        } finally {
            close();
        }
    });

    test("passes on why the panel could not slice", async () => {
        const close = openPanel(() => ({ error: "Te groot voor het printbed" }));
        try {
            const result = JSON.parse((await tool().handler({})) as string);

            expect(result.error).toBe("Te groot voor het printbed");
        } finally {
            close();
        }
    });
});

describe("offBed", () => {
    const part = (name: string, z: number | undefined) => ({
        name,
        boundingBox: () => (z === undefined ? undefined : { min: { z } }),
    });

    test("lists the solids that float or sink, not those on the bed", () => {
        expect(
            offBed([part("kast", 0), part("deksel", 12.34), part("voet", -3), part("leeg", undefined)]),
        ).toEqual([
            { name: "deksel", lowestZ: 12.3 },
            { name: "voet", lowestZ: -3 },
        ]);
    });
});

describe("get_print_progress", () => {
    const tool = () => buildPrintTools().find((t) => t.name === "get_print_progress")!;

    afterEach(() => {
        localStorage.removeItem("kneed.printerHost");
        delete (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    });

    test("asks for a printer address first", async () => {
        const result = JSON.parse((await tool().handler({})) as string);
        expect(result.error).toContain("Printer zoeken");
    });

    test("reads the progress from the printer in the Printen panel", async () => {
        localStorage.setItem("kneed.printerHost", "192.168.1.50");
        const calls: unknown[] = [];
        (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {
            invoke: async (command: string, args: unknown) => {
                calls.push([command, args]);
                if (command === "printer_slots")
                    return [
                        { slot: 1, kind: "PLA", color: "#ffffff" },
                        { slot: 2, kind: "", color: "#000000" },
                    ];
                return { state: "printing", percent: 40, secondsLeft: 600 };
            },
        };

        const result = JSON.parse((await tool().handler({})) as string);

        expect(calls).toEqual([
            ["printer_progress", { host: "192.168.1.50", kind: "creality" }],
            ["printer_slots", { host: "192.168.1.50" }],
        ]);
        expect(result).toEqual({
            state: "printing",
            percent: 40,
            secondsLeft: 600,
            cfs: [
                { slot: 1, kind: "PLA", color: "#ffffff" },
                { slot: 2, empty: true },
            ],
        });
    });

    test("leaves the CFS out for a Klipper printer", async () => {
        localStorage.setItem("kneed.printerHost", "192.168.1.60");
        localStorage.setItem("kneed.printerKind", "moonraker");
        const calls: string[] = [];
        (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {
            invoke: async (command: string) => {
                calls.push(command);
                return { state: "standby" };
            },
        };
        try {
            const result = JSON.parse((await tool().handler({})) as string);
            expect(calls).toEqual(["printer_progress"]);
            expect(result).toEqual({ state: "standby" });
        } finally {
            localStorage.removeItem("kneed.printerKind");
        }
    });
});

describe("get_print_settings", () => {
    const tool = () => buildPrintTools().find((t) => t.name === "get_print_settings")!;

    afterEach(() => {
        localStorage.removeItem(PRINT_SETTINGS_KEY);
        delete (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    });

    test("digests a profile: one-value lists unwrapped, nil and unknown keys left out", () => {
        expect(
            profileDigest({ nozzle_temperature: ["220"], filament_retraction_length: ["nil"], other: 1 }, [
                "nozzle_temperature",
                "filament_retraction_length",
            ]),
        ).toEqual({ nozzle_temperature: "220" });
    });

    test("reads the chosen filament and quality profiles in the desktop app", async () => {
        localStorage.setItem(
            PRINT_SETTINGS_KEY,
            JSON.stringify({ filament: "filament/CR-PLA @K2-all.json", process: "process/0.20mm.json" }),
        );
        const asked: unknown[] = [];
        (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {
            invoke: async (_command: string, args: { file: string }) => {
                asked.push(args.file);
                return args.file.startsWith("filament")
                    ? { filament_type: ["PLA"], nozzle_temperature: ["220"], hot_plate_temp: ["50"] }
                    : { layer_height: "0.2", wall_loops: "2" };
            },
        };

        const result = JSON.parse((await tool().handler({})) as string);

        expect(asked).toEqual(["filament/CR-PLA @K2-all.json", "process/0.20mm.json"]);
        expect(result.filamentProfile).toEqual({
            filament_type: "PLA",
            nozzle_temperature: "220",
            hot_plate_temp: "50",
        });
        expect(result.qualityProfile).toEqual({ layer_height: "0.2", wall_loops: "2" });
        expect(result.settings.filament).toBe("filament/CR-PLA @K2-all.json");
    });

    test("says the profiles are desktop-only in the browser", async () => {
        const result = JSON.parse((await tool().handler({})) as string);
        expect(result.profiles).toMatch(/desktop/);
        expect(result.settings.printer).toBe("Creality K2 0.4 nozzle");
    });
});

describe("applySupportRole", () => {
    test("marks parts, leaves the ones already marked, and turns them back", () => {
        const document = createMockDocument();
        const plain = new Material({ document, name: "Default", color: 0xdddddd });
        document.modelManager.materials.push(plain);
        const a = { name: "A", materialId: plain.id } as unknown as INode;
        const b = { name: "B", materialId: plain.id } as unknown as INode;

        expect(applySupportRole(document, [a], "blocker")).toEqual({ changed: ["A"], unchanged: [] });
        expect(applySupportRole(document, [a, b], "blocker")).toEqual({ changed: ["B"], unchanged: ["A"] });
        expect(supportRoleOf(document, b)).toBe("blocker");

        applySupportRole(document, [b], "enforcer");
        expect(supportRoleOf(document, b)).toBe("enforcer");
        expect(applySupportRole(document, [a, b], "none")).toEqual({ changed: ["A", "B"], unchanged: [] });
        expect(supportRoleOf(document, a)).toBeUndefined();
        expect(supportRoleOf(document, b)).toBeUndefined();
    });
});

describe("set_print_settings with partIds", () => {
    afterEach(() => {
        rs.unstubAllGlobals();
    });

    test("gives only those parts their own infill and walls", async () => {
        const app = createMockApplication();
        const document = new TestDocument();
        const part = new FolderNode({ document, name: "Deksel" });
        document.modelManager.addNode(part);
        (app as unknown as { activeView: unknown }).activeView = { document };
        rs.stubGlobal("app", app);
        const tool = buildPrintTools().find((t) => t.name === "set_print_settings")!;
        const before = loadPrintSettings();
        const call = async (args: Record<string, unknown>) =>
            JSON.parse((await tool.handler(args)) as string);

        const reply = await call({ partIds: [part.id], infillPercent: 80, walls: 5 });
        expect(reply).toEqual({ parts: [{ name: "Deksel", infill: 80, walls: 5 }] });
        expect(loadPrintSettings()).toEqual(before);

        const reset = await call({ partIds: [part.id], walls: 0 });
        expect(reset.parts[0]).toEqual({ name: "Deksel", infill: 80 });
        expect((await call({ partIds: ["nope"], walls: 2 })).error).toContain("nope");
    });
});
