// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/** Where the Printen panel keeps its choices, and the event that tells it someone else changed them. */
export const PRINT_SETTINGS_KEY = "kneed.print";
export const PRINT_SETTINGS_EVENT = "kneed-print-settings";

/** The infill patterns the panel offers, as OrcaSlicer names them. */
export const INFILL_PATTERNS = ["grid", "gyroid", "cubic", "honeycomb", "lightning"] as const;
export type InfillPattern = (typeof INFILL_PATTERNS)[number];
/** Where each layer's wall starts and ends, as OrcaSlicer names it. */
export const SEAM_POSITIONS = ["aligned", "back", "nearest", "random"] as const;
export type SeamPosition = (typeof SEAM_POSITIONS)[number];

export interface PrintSettings {
    printer: string;
    process: string;
    filament: string;
    infillPercent: number;
    supports: boolean;
    brim: boolean;
    autoOrient: boolean;
    showOverhang: boolean;
    multiColor: boolean;
    /** What a kilogram of filament costs, for the cost line after a slice. */
    pricePerKg: number;
    /** How many of the model to print at once; the slicer lays them out over the bed. */
    copies: number;
    /** Wall loops (perimeters), 1-10; unset keeps the quality profile's own. */
    walls?: number;
    /** Iron the top surfaces smooth (a second, flat pass; it takes longer). */
    ironing?: boolean;
    /** Tree supports instead of the profile's normal ones: less material, easier to remove. */
    treeSupports?: boolean;
    /** Vase mode: one wall spiralling up, no top and no infill (OrcaSlicer's spiral mode). */
    vase?: boolean;
    /** Fuzzy skin: a rough, textured outer wall that hides layer lines. */
    fuzzySkin?: boolean;
    /** OrcaSlicer's sparse infill pattern (one of `INFILL_PATTERNS`); unset keeps the profile's own. */
    infillPattern?: InfillPattern;
    /** Where the seam of each layer goes (one of `SEAM_POSITIONS`); unset keeps the profile's own. */
    seam?: SeamPosition;
    /** Supports only where they stand on the bed, never on the part itself. */
    supportsOnBedOnly?: boolean;
    /**
     * A material asked for by name ("PETG") rather than by profile; the panel resolves it
     * against the filaments of the chosen printer the next time it fills its lists.
     */
    material?: string;
    /**
     * A layer height asked for in mm (0.12) rather than by profile; the panel picks the quality
     * whose layer height is nearest the next time it fills its lists.
     */
    layerHeight?: number;
    /**
     * Changes from the "Alle instellingen" window to the quality profile, by OrcaSlicer's own
     * key ("outer_wall_speed": "120"). They are written over the profile last, so they win.
     */
    processOverrides?: Record<string, string>;
    /** The same for the filament profile ("nozzle_temperature": "215"). */
    filamentOverrides?: Record<string, string>;
    /** The same for the printer profile ("retraction_length": "0.6"). */
    printerOverrides?: Record<string, string>;
}

/** The panel's own controls, with the OrcaSlicer key each of them decides. */
const PANEL_KEYS: readonly (readonly [keyof PrintSettings, string])[] = [
    ["infillPercent", "sparse_infill_density"],
    ["supports", "enable_support"],
    ["brim", "brim_type"],
    ["ironing", "ironing_type"],
    ["vase", "spiral_mode"],
    ["treeSupports", "support_type"],
    ["fuzzySkin", "fuzzy_skin"],
    ["walls", "wall_loops"],
    ["infillPattern", "sparse_infill_pattern"],
    ["seam", "seam_position"],
    ["supportsOnBedOnly", "support_on_build_plate_only"],
];

/**
 * What the panel's own controls write into the quality profile, as src-tauri/src/slicer.rs
 * does it; the window shows these as the values in force, so the two never disagree.
 */
export function panelProcessValues(settings: PrintSettings): Record<string, string> {
    const onOff = (value: boolean) => (value ? "1" : "0");
    const values: Record<string, string> = {
        sparse_infill_density: `${settings.infillPercent}%`,
        enable_support: onOff(settings.supports),
        brim_type: settings.brim ? "outer_only" : "no_brim",
    };
    if (settings.walls !== undefined) values["wall_loops"] = String(settings.walls);
    if (settings.infillPattern !== undefined) values["sparse_infill_pattern"] = settings.infillPattern;
    if (settings.ironing !== undefined) values["ironing_type"] = settings.ironing ? "top" : "no ironing";
    if (settings.treeSupports !== undefined)
        values["support_type"] = settings.treeSupports ? "tree(auto)" : "normal(auto)";
    if (settings.vase !== undefined) values["spiral_mode"] = onOff(settings.vase);
    if (settings.seam !== undefined) values["seam_position"] = settings.seam;
    if (settings.supportsOnBedOnly !== undefined)
        values["support_on_build_plate_only"] = onOff(settings.supportsOnBedOnly);
    if (settings.fuzzySkin !== undefined) values["fuzzy_skin"] = settings.fuzzySkin ? "external" : "none";
    return values;
}

/**
 * `next` without the window's changes that a panel control has just overruled: whichever of
 * the two was touched last decides, so a ticked box in the panel is never silently ignored.
 */
export function dropOverruledOverrides(previous: PrintSettings, next: PrintSettings): PrintSettings {
    const overrides = next.processOverrides;
    if (!overrides) return next;
    const kept = { ...overrides };
    for (const [field, key] of PANEL_KEYS) {
        // an unticked box is stored as false or not at all: the same thing
        if ((previous[field] || undefined) !== (next[field] || undefined)) delete kept[key];
    }
    return { ...next, processOverrides: kept };
}

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
    printer: "Creality K2 0.4 nozzle",
    process: "",
    filament: "",
    infillPercent: 15,
    supports: false,
    brim: false,
    autoOrient: false,
    showOverhang: true,
    multiColor: false,
    pricePerKg: 20,
    copies: 1,
};

export function loadPrintSettings(): PrintSettings {
    try {
        return { ...DEFAULT_PRINT_SETTINGS, ...JSON.parse(localStorage.getItem(PRINT_SETTINGS_KEY) ?? "{}") };
    } catch {
        return { ...DEFAULT_PRINT_SETTINGS };
    }
}

export function storePrintSettings(settings: PrintSettings) {
    localStorage.setItem(PRINT_SETTINGS_KEY, JSON.stringify(settings));
}

/** Changes some settings from outside the panel (the assistant) and lets an open panel follow. */
export function changePrintSettings(changes: Partial<PrintSettings>): PrintSettings {
    const settings = { ...loadPrintSettings(), ...changes };
    settings.infillPercent = Math.min(100, Math.max(0, Math.round(settings.infillPercent)));
    storePrintSettings(settings);
    window.dispatchEvent(new Event(PRINT_SETTINGS_EVENT));
    return settings;
}

/** The profile among `names` that best matches a material asked for by name, if any. */
export function matchMaterial(names: string[], material: string): number {
    const wanted = material
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, " ");
    if (!wanted) return -1;
    const words = names.map((n) =>
        n
            .split(" @")[0]
            .toUpperCase()
            .replace(/[\s-]+/g, " "),
    );
    const n = names.length;
    // A whole-word hit beats a substring; ending in the material ("Generic PLA") beats a variant
    // ("Generic PLA CF"); a Creality profile beats a generic one, which beats another brand's.
    const rank = (w: string, i: number) => {
        if (!` ${w} `.includes(` ${wanted} `)) return Number.POSITIVE_INFINITY;
        const maker = /^CR |CREALITY/.test(w) ? 0 : /GENERIC/.test(w) ? n : 2 * n;
        return i + maker + (w.endsWith(wanted) ? 0 : 3 * n);
    };
    const hits = words.map(rank);
    const best = Math.min(...hits);
    if (Number.isFinite(best)) return best % n;
    return words.findIndex((w) => w.includes(wanted));
}

/**
 * The quality profile among `names` ("0.12mm Detail @…") whose layer height is nearest `mm`; on a
 * tie a Standard or Optimal profile wins over a special one (HueForge, SuperDetail). -1 when none
 * names a layer height.
 */
export function matchLayerHeight(names: string[], mm: number): number {
    let best = -1;
    let bestScore = Number.POSITIVE_INFINITY;
    names.forEach((name, i) => {
        const height = /^(\d+(?:\.\d+)?)\s*mm/i.exec(name.trim());
        if (!height) return;
        const plain = /Standard|Optimal/i.test(name) ? 0 : 1e-4;
        const score = Math.abs(Number(height[1]) - mm) + plain;
        if (score < bestScore) {
            bestScore = score;
            best = i;
        }
    });
    return best;
}

/** What the last slice made, kept for the assistant ("how long will it print?"). */
export const LAST_SLICE_KEY = "kneed.lastSlice";

/** The filament cost of `grams`, at `pricePerKg`. */
export function filamentCost(grams: number, pricePerKg: number): number {
    return (grams / 1000) * Math.max(0, pricePerKg);
}

export interface SliceSummary {
    /** Profile names as the panel shows them. */
    printer: string;
    process: string;
    filament: string;
    infillPercent: number;
    supports: boolean;
    printSeconds?: number;
    filamentGrams?: number;
    filamentMeters?: number;
    layers?: number;
    slotGrams?: number[];
    filamentChanges?: number;
    /** Filament cost in euro at the panel's price per kg. */
    cost?: number;
    /** When it was sliced (ISO time): a later edit makes it stale. */
    slicedAt: string;
}

export function storeSliceSummary(summary: SliceSummary | undefined) {
    if (summary === undefined) localStorage.removeItem(LAST_SLICE_KEY);
    else localStorage.setItem(LAST_SLICE_KEY, JSON.stringify(summary));
}

export function loadSliceSummary(): SliceSummary | undefined {
    try {
        return JSON.parse(localStorage.getItem(LAST_SLICE_KEY) ?? "null") ?? undefined;
    } catch {
        return undefined;
    }
}

/** The assistant asks an open Printen panel to slice; the panel answers when it is done. */
export const SLICE_REQUEST_EVENT = "kneed-slice-request";
export const SLICE_DONE_EVENT = "kneed-slice-done";

export interface SliceDone {
    /** Why nothing was sliced, in the panel's words; absent on success. */
    error?: string;
}

/** Asks the open panel to slice and waits for its answer (or gives up after `timeoutMs`). */
export function requestSlice(timeoutMs: number): Promise<SliceDone> {
    return new Promise((resolve) => {
        const timer = setTimeout(() => finish({ error: "The slicer did not answer in time." }), timeoutMs);
        const onDone = (event: Event) => finish((event as CustomEvent<SliceDone>).detail ?? {});
        function finish(done: SliceDone) {
            clearTimeout(timer);
            window.removeEventListener(SLICE_DONE_EVENT, onDone);
            resolve(done);
        }
        window.addEventListener(SLICE_DONE_EVENT, onDone);
        window.dispatchEvent(new Event(SLICE_REQUEST_EVENT));
    });
}
