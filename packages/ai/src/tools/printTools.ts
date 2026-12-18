// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type BedSize,
    changePrintSettings,
    checkStl,
    fitsBed,
    hasPartPrintSettings,
    type IDocument,
    INFILL_PATTERNS,
    type INode,
    loadPrintSettings,
    loadSliceSummary,
    needsSupports,
    type PrintSettings,
    PubSub,
    parseStock,
    partPrintSettings,
    printableNodes,
    requestSlice,
    SEAM_POSITIONS,
    type SupportRole,
    setPartPrintSettings,
    slotKey,
    spoolIn,
    storedBed,
    supportRoleOf,
    toggleSupportRole,
} from "@chili3d/core";
import type { Tool } from "../llm/types";
import { desktopInvoke } from "../settings";
import { findNode, getDocument } from "./documentContext";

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
                "Check whether the visible solids can be 3D-printed as they lie: overall size, whether it fits the chosen printer's bed, the downward-facing area steeper than 45° that would need supports, and solids whose lowest point is not on the bed (offBed, lowest z in mm). Use it before advising on printing, orientation or supports.",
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
                    offBed: offBed(nodes),
                });
            },
        },
        buildGetPrintSettingsTool(),
        buildSetPrintSettingsTool(),
        buildLastSliceTool(),
        buildSliceTool(),
        buildPrintProgressTool(),
        buildSupportRoleTool(),
    ];
}

/** The solids that float above the bed or sink into it, with their lowest z. */
export function offBed(nodes: { name: string; boundingBox(): { min: { z: number } } | undefined }[]) {
    return nodes.flatMap((node) => {
        const z = node.boundingBox()?.min.z;
        return z === undefined || Math.abs(z) < 0.05 ? [] : [{ name: node.name, lowestZ: round(z) }];
    });
}

const BOOLEAN_SETTINGS = [
    "supports",
    "brim",
    "autoOrient",
    "ironing",
    "vase",
    "fuzzySkin",
    "treeSupports",
    "supportsOnBedOnly",
] as const;

/** What the assistant needs from a filament profile to judge a print, by OrcaSlicer key. */
const FILAMENT_KEYS = [
    "filament_type",
    "nozzle_temperature",
    "nozzle_temperature_initial_layer",
    "nozzle_temperature_range_low",
    "nozzle_temperature_range_high",
    "hot_plate_temp",
    "chamber_temperature",
    "filament_max_volumetric_speed",
    "fan_min_speed",
    "fan_max_speed",
    "overhang_fan_speed",
    "filament_flow_ratio",
    "filament_density",
    "filament_retraction_length",
];

/** The same for the quality (process) profile. */
const PROCESS_KEYS = [
    "layer_height",
    "wall_loops",
    "top_shell_layers",
    "bottom_shell_layers",
    "sparse_infill_density",
    "sparse_infill_pattern",
    "outer_wall_speed",
    "enable_support",
    "support_type",
];

/** The chosen keys of a profile, a one-value list unwrapped and Orca's "nil" left out. */
export function profileDigest(profile: unknown, keys: readonly string[]): Record<string, unknown> {
    const digest: Record<string, unknown> = {};
    if (typeof profile !== "object" || profile === null) return digest;
    for (const key of keys) {
        let value = (profile as Record<string, unknown>)[key];
        if (Array.isArray(value) && value.length === 1) value = value[0];
        if (value === undefined || value === "nil") continue;
        digest[key] = value;
    }
    return digest;
}

/** Read-only: the Printen settings, and in the desktop app what the chosen profiles hold. */
function buildGetPrintSettingsTool(): Tool {
    return {
        name: "get_print_settings",
        description:
            "Read the print settings and the chosen filament and quality profiles (temperatures, fans, max flow, layer height). Read before advising on settings.",
        parameters: { type: "object", properties: {} },
        handler: async () => {
            const settings = loadPrintSettings();
            const profile = async (file: string, keys: readonly string[]) =>
                file ? profileDigest(await desktopInvoke("slicer_profile", { file }), keys) : {};
            const filament = await profile(settings.filament, FILAMENT_KEYS);
            const quality = await profile(settings.process, PROCESS_KEYS);
            const found = Object.keys(filament).length + Object.keys(quality).length > 0;
            const document = getDocument();
            const own = document
                ? printableNodes(document)
                      .filter(hasPartPrintSettings)
                      .map((n) => ({ id: n.id, name: n.name, ...partPrintSettings(n) }))
                : [];
            return JSON.stringify({
                settings,
                ...(own.length > 0 ? { partSettings: own } : {}),
                ...(found
                    ? { filamentProfile: filament, qualityProfile: quality }
                    : { profiles: "Not readable here: only the Kneed desktop app has them." }),
            });
        },
    };
}

/** The assistant's hand on the Printen panel: material, infill and the three on/off choices. */
function buildSetPrintSettingsTool(): Tool {
    return {
        name: "set_print_settings",
        description:
            "Set material, layer height, infill, walls, supports, brim, auto-orient for the next slice. Only the given fields change: material by name (PLA, PETG, ABS, TPU). Use it after check_printability when the advice is to change a setting, or when the user asks for one.",
        parameters: {
            type: "object",
            properties: {
                material: { type: "string", description: "Filament material, e.g. PLA, PETG, ABS, TPU." },
                infillPercent: { type: "number", description: "Infill, 0-100 %." },
                supports: { type: "boolean" },
                brim: { type: "boolean" },
                ironing: { type: "boolean", description: "Iron the top surfaces smooth (slower)." },
                vase: { type: "boolean", description: "Vase mode: one spiralling wall, no top or infill." },
                fuzzySkin: { type: "boolean", description: "Rough, textured outer wall." },
                treeSupports: {
                    type: "boolean",
                    description: "Tree supports: less material, easier to remove.",
                },
                supportsOnBedOnly: {
                    type: "boolean",
                    description: "Supports only from the bed, not on the part.",
                },
                seam: {
                    type: "string",
                    enum: [...SEAM_POSITIONS, "profile"],
                    description: "Where each layer's seam goes; back hides it at the rear.",
                },
                autoOrient: { type: "boolean", description: "Let the slicer choose the orientation." },
                copies: { type: "number", description: "How many to print at once, 1-50." },
                infillPattern: {
                    type: "string",
                    enum: [...INFILL_PATTERNS, "profile"],
                    description: "gyroid: strong; lightning: fast; profile: the quality's own.",
                },
                layerHeight: {
                    type: "number",
                    description: "mm: 0.12 fine, 0.2 normal, 0.28 fast",
                },
                walls: {
                    type: "number",
                    description: "Wall loops 1-10 (more is stronger); 0: the quality's own.",
                },
                partIds: {
                    type: "array",
                    items: { type: "string" },
                    description:
                        "Node ids: give only these parts their own infillPercent and/or walls (other fields are ignored). infillPercent -1 or walls 0 returns a part to the panel's value.",
                },
            },
        },
        handler: async (args: Record<string, unknown>) => {
            if (Array.isArray(args["partIds"])) return setPartSettings(args["partIds"].map(String), args);
            const changes: Partial<PrintSettings> = {};
            const { material, infillPercent, copies, walls, infillPattern } = args;
            if (infillPattern === "profile") changes.infillPattern = undefined;
            const pattern = INFILL_PATTERNS.find((candidate) => candidate === infillPattern);
            if (pattern !== undefined) changes.infillPattern = pattern;
            if (args["seam"] === "profile") changes.seam = undefined;
            const seam = SEAM_POSITIONS.find((candidate) => candidate === args["seam"]);
            if (seam !== undefined) changes.seam = seam;
            if (typeof walls === "number" && Number.isFinite(walls))
                changes.walls = walls < 1 ? undefined : Math.min(10, Math.round(walls));
            if (typeof copies === "number" && Number.isFinite(copies))
                changes.copies = Math.min(50, Math.max(1, Math.round(copies)));
            if (typeof material === "string" && material.trim()) changes.material = material;
            const { layerHeight } = args;
            if (typeof layerHeight === "number" && layerHeight > 0 && layerHeight < 1)
                changes.layerHeight = layerHeight;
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
                ironing: settings.ironing ?? false,
                vase: settings.vase ?? false,
                fuzzySkin: settings.fuzzySkin ?? false,
                treeSupports: settings.treeSupports ?? false,
                supportsOnBedOnly: settings.supportsOnBedOnly ?? false,
                seam: settings.seam ?? null,
                copies: settings.copies,
                walls: settings.walls ?? null,
                infillPattern: settings.infillPattern ?? null,
                material: settings.material ?? null,
                layerHeight: settings.layerHeight ?? null,
            });
        },
    };
}

/** The outcome of the last slice in the Printen panel: print time, filament, layers. */
function buildLastSliceTool(): Tool {
    return {
        name: "get_last_slice",
        description:
            "Read the last slice result (print time, filament, layers). It also names the printer, quality, filament, infill, supports, grams per CFS slot, colour changes and slicedAt. A model edited after slicedAt has to be sliced again for current numbers.",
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

const PANEL_TAG = "kneed-print-panel";
const SLICE_TIMEOUT_MS = 5 * 60 * 1000;

/** Opens the Printen panel when it is closed, and waits until it is in the page. */
async function openPrintPanel(): Promise<boolean> {
    if (document.querySelector(PANEL_TAG)) return true;
    PubSub.default.pub("executeCommand", "print.toggle");
    for (let i = 0; i < 30; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        if (document.querySelector(PANEL_TAG)) return true;
    }
    return false;
}

/** Slices the visible solids with the panel's settings, exactly as its Slicen button does. */
function buildSliceTool(): Tool {
    return {
        name: "slice_model",
        description:
            "Slice the visible solids with the Printen settings and return print time and filament. It opens the panel if needed and works as its Slicen button does. Takes up to a few minutes. Never sends anything to a printer.",
        parameters: { type: "object", properties: {} },
        handler: async () => {
            if (!(await openPrintPanel()))
                return JSON.stringify({ error: "The Printen panel did not open." });
            const done = await requestSlice(SLICE_TIMEOUT_MS);
            if (done.error) return JSON.stringify({ error: done.error });
            return JSON.stringify(loadSliceSummary() ?? { error: "The slice left no result." });
        },
    };
}

/** Read-only: where the print on the printer stands, from the address in the Printen panel. */
function buildPrintProgressTool(): Tool {
    return {
        name: "get_print_progress",
        description:
            "Read how far the printer is: state, percent, time left, temperatures, file, CFS filament and grams left.",
        parameters: { type: "object", properties: {} },
        handler: async () => {
            const host = localStorage.getItem("kneed.printerHost") ?? "";
            if (host === "")
                return JSON.stringify({
                    error: "No printer address yet: use Printer zoeken in the Printen panel.",
                });
            const kind = localStorage.getItem("kneed.printerKind") === "moonraker" ? "moonraker" : "creality";
            const progress = await desktopInvoke("printer_progress", { host, kind });
            if (progress === undefined)
                return JSON.stringify({
                    error: "The printer did not answer (or this is not the Kneed desktop app).",
                });
            if (kind === "moonraker") return JSON.stringify(progress);
            return JSON.stringify({ ...(progress as object), cfs: await readCfs(host) });
        },
    };
}

/** The CFS slots as the printer reports them, an empty slot named so; undefined when it gives none. */
async function readCfs(host: string) {
    const slots = (await desktopInvoke("printer_slots", { host })) as
        | { slot: number; kind: string; color: string }[]
        | undefined;
    if (!Array.isArray(slots) || slots.length === 0) return undefined;
    const stock = parseStock(localStorage.getItem("kneed.spoolStock"));
    return slots.map(({ slot, kind, color }) => {
        if (kind === "") return { slot, empty: true };
        const spool = spoolIn(stock, slotKey(1, slot));
        return spool ? { slot, kind, color, gramsLeft: Math.round(spool.remaining) } : { slot, kind, color };
    });
}

/** set_print_settings for some parts alone: their own infill and walls. */
function setPartSettings(ids: string[], args: Record<string, unknown>): string {
    const document = getDocument();
    if (!document) return JSON.stringify({ error: "No document is open." });
    const missing = ids.filter((id) => !findNode(document, id));
    if (ids.length === 0 || missing.length > 0)
        return JSON.stringify({ error: `Unknown node ids: ${missing.join(", ") || "(none given)"}` });
    const { infillPercent, walls } = args;
    const change: { infill?: number | null; walls?: number | null } = {};
    if (typeof infillPercent === "number" && Number.isFinite(infillPercent))
        change.infill = infillPercent < 0 ? null : Math.min(100, Math.round(infillPercent));
    if (typeof walls === "number" && Number.isFinite(walls))
        change.walls = walls < 1 ? null : Math.min(20, Math.round(walls));
    if (Object.keys(change).length === 0)
        return JSON.stringify({ error: "With partIds, give infillPercent and/or walls." });
    const nodes = ids.map((id) => findNode(document, id)!);
    setPartPrintSettings(document, nodes, change);
    return JSON.stringify({ parts: nodes.map((n) => ({ name: n.name, ...partPrintSettings(n) })) });
}

/** What the support-role tool did to each part, by name. */
export function applySupportRole(
    document: IDocument,
    nodes: INode[],
    role: SupportRole | "none",
): { changed: string[]; unchanged: string[] } {
    const solids: INode[] = nodes.filter((n) => "materialId" in n);
    const wanted = (n: INode) => supportRoleOf(document, n) === (role === "none" ? undefined : role);
    const todo = solids.filter((n) => !wanted(n));
    if (role !== "none") {
        if (todo.length > 0) toggleSupportRole(document, todo, role);
    } else {
        for (const r of ["blocker", "enforcer"] as const) {
            const group = todo.filter((n) => supportRoleOf(document, n) === r);
            if (group.length > 0) toggleSupportRole(document, group, r);
        }
    }
    return {
        changed: todo.map((n) => n.name),
        unchanged: nodes.filter((n) => !todo.includes(n)).map((n) => n.name),
    };
}

function buildSupportRoleTool(): Tool {
    return {
        name: "set_support_role",
        description: "Mark solids as support blocker, support enforcer, or normal part again (none).",
        parameters: {
            type: "object",
            properties: {
                ids: { type: "array", items: { type: "string" }, description: "Node ids" },
                role: { type: "string", enum: ["blocker", "enforcer", "none"] },
            },
            required: ["ids", "role"],
        },
        handler: async (args) => {
            const document = getDocument();
            if (!document) return JSON.stringify({ error: "No document is open." });
            const role = args["role"];
            if (role !== "blocker" && role !== "enforcer" && role !== "none")
                return JSON.stringify({ error: "role must be blocker, enforcer or none." });
            const ids = Array.isArray(args["ids"]) ? args["ids"].map(String) : [];
            const missing = ids.filter((id) => !findNode(document, id));
            if (ids.length === 0 || missing.length > 0)
                return JSON.stringify({ error: `Unknown node ids: ${missing.join(", ") || "(none given)"}` });
            const nodes = ids.map((id) => findNode(document, id)!);
            return JSON.stringify(applySupportRole(document, nodes, role));
        },
    };
}
