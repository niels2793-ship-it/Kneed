// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/** Where the Printen panel keeps its choices, and the event that tells it someone else changed them. */
export const PRINT_SETTINGS_KEY = "kneed.print";
export const PRINT_SETTINGS_EVENT = "kneed-print-settings";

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
    /**
     * A material asked for by name ("PETG") rather than by profile; the panel resolves it
     * against the filaments of the chosen printer the next time it fills its lists.
     */
    material?: string;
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
