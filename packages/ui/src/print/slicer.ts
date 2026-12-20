// Part of the Kneed project, under the AGPL-3.0 License.
//
// The bridge from the page to the desktop shell's slicer commands (src-tauri/src/slicer.rs).
// In a plain browser there is no shell, and every call reports that instead of failing.

import type { BedSize, PrinterSpool } from "@chili3d/core";
import type { GcodeThumbnail } from "./thumbnails";

export interface CatalogEntry {
    name: string;
    file: string;
    printerModel?: string;
    nozzle?: string;
    /** OrcaSlicer's printable_area: corner points as "XxY" strings. */
    bed?: string[] | string;
    /** OrcaSlicer's printable_height (mm). */
    height?: string;
    compatible: string[];
    layerHeight?: string;
    filamentType?: string;
}

export interface SlicerCatalog {
    orcaVersion: string;
    printers: CatalogEntry[];
    processes: CatalogEntry[];
    filaments: CatalogEntry[];
}

/** Creality's own protocol (K1/K2 on stock firmware) or Klipper's Moonraker. */
export type PrinterKind = "creality" | "moonraker";

export type PrintControl = "pause" | "resume" | "stop";

export interface PrinterInfo {
    state: string;
    hostname: string;
}

/** Where a print on the printer stands (src-tauri/src/printer.rs `PrintProgress`). */
export interface PrintProgress {
    state: "printing" | "paused" | "done" | "idle" | "unknown";
    percent?: number;
    secondsLeft?: number;
    file?: string;
    /** Heater readings in °C, read only; null where the printer does not say. */
    temperatures?: PrinterTemperatures;
}

/** src-tauri/src/creality.rs `Temperatures`. */
export interface PrinterTemperatures {
    nozzle?: number | null;
    nozzleTarget?: number | null;
    bed?: number | null;
    bedTarget?: number | null;
    chamber?: number | null;
}

/** A filament slot of the printer's first CFS (src-tauri/src/printer.rs `CfsSlot`). */
export interface CfsSlot {
    slot: number;
    /** The material type, e.g. "PLA"; empty when the slot holds no filament. */
    kind: string;
    color: string;
}

/** What a slot is set to from Kneed (src-tauri/src/cfs.rs `SlotEdit`). */
export interface SlotEdit {
    boxId: number;
    /** 1-4. */
    slot: number;
    kind: string;
    /** "#rrggbb". */
    color: string;
    vendor?: string;
    name?: string;
    minTemp?: number;
    maxTemp?: number;
}

/** A printer found on the network (src-tauri/src/discover.rs `FoundPrinter`). */
export interface FoundPrinter {
    host: string;
    kind: PrinterKind;
    /** The model for people; empty when the printer does not say. */
    name: string;
}

export interface SlicerStatus {
    slicerFound: boolean;
    slicerPath?: string;
    profilesFound: boolean;
}

export interface SliceOptions {
    printer: string;
    process: string;
    filament: string;
    infillPercent: number;
    supports: boolean;
    brim: boolean;
    /** Wall loops; unset keeps the quality profile's own. */
    walls?: number;
    /** Sparse infill pattern; unset keeps the quality profile's own. */
    infillPattern?: string;
    /** Iron the top surfaces smooth. */
    ironing?: boolean;
    /** Tree supports instead of normal ones. */
    treeSupports?: boolean;
    /** Vase mode: one spiralling wall. */
    vase?: boolean;
    /** A rough, textured outer wall. */
    fuzzySkin?: boolean;
    /** Where each layer's seam goes; unset keeps the quality profile's own. */
    seam?: string;
    /** Supports only where they stand on the bed. */
    supportsOnBedOnly?: boolean;
    /** Any other quality setting by OrcaSlicer's key; written last, so it wins. */
    processOverrides?: Record<string, string>;
    /** Any filament setting by OrcaSlicer's key. */
    filamentOverrides?: Record<string, string>;
    /** The printer settings the Printer tab offers, by OrcaSlicer's key. */
    printerOverrides?: Record<string, string>;
    /** The model has support enforcers: with supports off they still get support there. */
    manualSupports?: boolean;
    /** Lay the parts out over the bed (several copies); by default only an STL is. */
    arrange?: boolean;
    /** Let the slicer turn the part to the side that needs the least support. */
    autoOrient: boolean;
    /** Filament slots in use, for a multi-colour 3MF; the one filament profile fills each. */
    filamentSlots?: number;
    /** Heights (mm) where the printer pauses, to drop in a magnet or a nut. */
    pauseHeights?: number[];
    /** A temperature tower: from which height (mm) each nozzle temperature applies. */
    temperatureSteps?: { height: number; temperature: number }[];
    /** Pictures of the model for the printer's screen, written into the G-code. */
    thumbnails?: GcodeThumbnail[];
}

export interface SliceResult {
    /** Grams per filament slot, in slot order. */
    slotGrams?: number[];
    filamentChanges?: number;
    gcodePath: string;
    printSeconds?: number;
    filamentGrams?: number;
    filamentMeters?: number;
    layers?: number;
}

type Invoke = (command: string, args?: unknown, options?: unknown) => Promise<unknown>;

function tauriInvoke(): Invoke | undefined {
    const internals = (globalThis as { __TAURI_INTERNALS__?: { invoke: Invoke } }).__TAURI_INTERNALS__;
    return internals?.invoke;
}

export function isDesktop(): boolean {
    return tauriInvoke() !== undefined;
}

async function call<T>(command: string, args?: unknown): Promise<T> {
    const invoke = tauriInvoke();
    if (!invoke) throw new Error("desktop only");
    return (await invoke(command, args)) as T;
}

export const Slicer = {
    status: () => call<SlicerStatus>("slicer_status"),
    catalog: () => call<SlicerCatalog>("slicer_catalog"),
    /** One profile of the catalog as OrcaSlicer reads it: every key with its value. */
    profile: (file: string) => call<Record<string, unknown>>("slicer_profile", { file }),
    /** A Uint8Array argument travels as the raw request body, without JSON encoding. */
    storeModel: (stl: Uint8Array) => call<string>("slicer_store_model", stl),
    slice: (modelPath: string, options: SliceOptions) =>
        call<SliceResult>("slicer_slice", { request: { modelPath, ...options } }),
    saveGcode: (source: string, target: string) => call<void>("slicer_save_gcode", { source, target }),
    readGcode: (path: string) => call<string>("slicer_read_gcode", { path }),
    /** A Klipper printer's Moonraker: its state, as a reachability check. */
    printerStatus: (host: string, kind: PrinterKind) => call<PrinterInfo>("printer_status", { host, kind }),
    /** Every printer on the computer's own network (Creality control port or Moonraker). */
    printerDiscover: () => call<FoundPrinter[]>("printer_discover"),
    /** The filament loaded in each slot of a Creality printer's CFS. */
    printerSlots: (host: string) => call<CfsSlot[]>("printer_slots", { host }),
    /** Everything a Creality printer says about each slot: material, colour, brand, what is left. */
    printerCfs: (host: string) => call<PrinterSpool[]>("printer_cfs", { host }),
    /** Sets what a slot holds, as the printer's own screen does; the printer refuses while printing. */
    printerSetSlot: (host: string, edit: SlotEdit) => call<void>("printer_set_slot", { host, edit }),
    printerProgress: (host: string, kind: PrinterKind) =>
        call<PrintProgress>("printer_progress", { host, kind }),
    /** Hands the camera's WebRTC offer (base64 JSON) to a Creality printer; its answer comes back. */
    printerCameraOffer: (host: string, offer: string) =>
        call<string>("printer_camera_offer", { host, offer }),
    /** Pauses, resumes or stops the print running on the printer. */
    printerControl: (host: string, kind: PrinterKind, action: PrintControl) =>
        call<void>("printer_control", { host, kind, action }),
    /** Uploads Kneed's own G-code to the printer and, with `start`, prints it at once. */
    /** `cfsSlots`: the CFS slot (1-4) of each of the G-code's filaments; empty prints from the spool holder. */
    printerSend: (
        host: string,
        kind: PrinterKind,
        gcodePath: string,
        name: string,
        start: boolean,
        cfsSlots: number[],
    ) => call<void>("printer_send", { host, kind, gcodePath, name, start, cfsSlots }),
    /** The dialog plugin's own save dialog; resolves to null when cancelled. */
    askSavePath: (defaultPath: string) =>
        call<string | null>("plugin:dialog|save", {
            options: { defaultPath, filters: [{ name: "G-code", extensions: ["gcode"] }] },
        }),
};

/**
 * Pause heights typed as "5" or "5; 12,4": a comma is the Dutch decimal mark, so heights are
 * parted by a semicolon or a space. The positive ones, sorted, each once.
 */
export function parsePauseHeights(text: string): number[] {
    const heights = text
        .split(/[;\s]+/)
        .map((part) => Number.parseFloat(part.replace(",", ".")))
        .filter((value) => Number.isFinite(value) && value > 0);
    return [...new Set(heights)].sort((a, b) => a - b);
}

/** Processes and filaments list the printers they suit; an empty list means "any". */
export function compatibleWith(entries: CatalogEntry[], printer: string): CatalogEntry[] {
    return entries.filter((x) => x.compatible.length === 0 || x.compatible.includes(printer));
}

export function formatDuration(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.round((seconds % 3600) / 60);
    return h > 0 ? `${h} u ${m} min` : `${m} min`;
}

/** The bounding size of OrcaSlicer's printable_area ("0x0", "220x0", ...). */
export function bedSize(entry: CatalogEntry | undefined): BedSize | undefined {
    if (!entry?.bed) return undefined;
    const corners = Array.isArray(entry.bed) ? entry.bed : entry.bed.split(",");
    const points = corners.map((c) => c.split("x").map(Number));
    const xs = points.map((p) => p[0]).filter(Number.isFinite);
    const ys = points.map((p) => p[1]).filter(Number.isFinite);
    if (xs.length === 0 || ys.length === 0) return undefined;
    const width = Math.max(...xs) - Math.min(...xs);
    const depth = Math.max(...ys) - Math.min(...ys);
    if (!(width > 0 && depth > 0)) return undefined;
    const height = Number(entry.height);
    return height > 0 ? { width, depth, height } : { width, depth };
}

/** Wall loops typed in the panel: a whole number 1-10, or undefined (empty: the profile's own). */
export function parseWalls(text: string): number | undefined {
    const walls = Number.parseInt(text, 10);
    return Number.isFinite(walls) ? Math.min(10, Math.max(1, walls)) : undefined;
}
