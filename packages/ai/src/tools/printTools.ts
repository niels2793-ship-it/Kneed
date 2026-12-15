// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type BedSize,
    changePrintSettings,
    checkStl,
    fitsBed,
    loadSliceSummary,
    needsSupports,
    type PrintSettings,
    printableNodes,
    storedBed,
} from "@chili3d/core";
import type { Tool } from "../llm/types";
import { getDocument } from "./documentContext";

const DEFAULT_BED: BedSize = { width: 260, depth: 260, height: 260 };

const round = (v: number) => Math.round(v * 10) / 10;

/**
 * Kneed's print advice: the size of what would be printed, whether it fits the chosen printer,
 * and how much of it hangs over air — the same check the Printen panel runs before slicing.
 */
export function buildPrintTools(): Tool[] {
    return [
        {
            name: "check_printability",
            description:
                "Check whether the visible solids can be 3D-printed as they lie: overall size, whether it fits the chosen printer's bed, and the downward-facing area steeper than 45° that would need supports. Use it before advising on printing, orientation or supports.",
            parameters: { type: "object", properties: {} },
            handler: async () => {
                const document = getDocument();
                if (!document) return JSON.stringify({ error: "No document is open." });
                const nodes = printableNodes(document);
                if (nodes.length === 0)
                    return JSON.stringify({ error: "There is no visible solid to print." });
                const parts = await globalThis.app.dataExchange.export(".stl binary", nodes);
                if (!parts) return JSON.stringify({ error: "The solids could not be meshed." });
                const check = checkStl(new Uint8Array(await new Blob(parts).arrayBuffer()));
                if (!check) return JSON.stringify({ error: "The mesh could not be read." });
                const bed = storedBed() ?? DEFAULT_BED;
                return JSON.stringify({
                    solids: nodes.map((n) => n.name),
                    sizeMm: check.size.map(round),
                    bedMm: [bed.width, bed.depth, bed.height ?? null],
                    fitsBed: fitsBed(check.size, bed, bed.height),
                    overhangCm2: round(check.overhangArea / 100),
                    surfaceCm2: round(check.totalArea / 100),
                    supportsAdvised: needsSupports(check),
                });
            },
        },
        buildSetPrintSettingsTool(),
        buildLastSliceTool(),
    ];
}

const BOOLEAN_SETTINGS = ["supports", "brim", "autoOrient"] as const;

/** The assistant's hand on the Printen panel: material, infill and the three on/off choices. */
function buildSetPrintSettingsTool(): Tool {
    return {
        name: "set_print_settings",
        description:
            "Change the print settings of the Printen panel (they apply to the next slice): the filament material by name (e.g. PLA, PETG, ABS, TPU), the infill percentage, and whether to add supports, a brim, or let the slicer turn the part to its best side. Only the given fields change. Use it after check_printability when the advice is to change a setting, or when the user asks for one.",
        parameters: {
            type: "object",
            properties: {
                material: { type: "string", description: "Filament material, e.g. PLA, PETG, ABS, TPU." },
                infillPercent: { type: "number", description: "Infill, 0-100 %." },
                supports: { type: "boolean" },
                brim: { type: "boolean" },
                autoOrient: { type: "boolean", description: "Let the slicer choose the orientation." },
            },
        },
        handler: async (args: Record<string, unknown>) => {
            const changes: Partial<PrintSettings> = {};
            const { material, infillPercent } = args;
            if (typeof material === "string" && material.trim()) changes.material = material;
            if (typeof infillPercent === "number" && Number.isFinite(infillPercent))
                changes.infillPercent = infillPercent;
            for (const key of BOOLEAN_SETTINGS) {
                if (typeof args[key] === "boolean") changes[key] = args[key];
            }
            if (Object.keys(changes).length === 0)
                return JSON.stringify({ error: "Give at least one setting to change." });
            const settings = changePrintSettings(changes);
            return JSON.stringify({
                changed: Object.keys(changes),
                infillPercent: settings.infillPercent,
                supports: settings.supports,
                brim: settings.brim,
                autoOrient: settings.autoOrient,
                material: settings.material ?? null,
            });
        },
    };
}

/** The outcome of the last slice in the Printen panel: print time, filament, layers. */
function buildLastSliceTool(): Tool {
    return {
        name: "get_last_slice",
        description:
            "Read the result of the last slice made in the Printen panel: printer, quality, filament, infill, supports, print time (seconds), filament used (grams, metres, per CFS slot), layers, colour changes and when it was sliced. A model edited after slicedAt has to be sliced again for current numbers.",
        parameters: { type: "object", properties: {} },
        handler: async () => {
            const summary = loadSliceSummary();
            if (!summary)
                return JSON.stringify({
                    error: "Nothing has been sliced yet: use Slicen in the Printen panel.",
                });
            return JSON.stringify(summary);
        },
    };
}
