// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type BedSize, checkStl, fitsBed, needsSupports, printableNodes, storedBed } from "@chili3d/core";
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
    ];
}
