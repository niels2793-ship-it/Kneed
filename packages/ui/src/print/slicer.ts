// Part of the Kneed project, under the AGPL-3.0 License.
//
// The bridge from the page to the desktop shell's slicer commands (src-tauri/src/slicer.rs).
// In a plain browser there is no shell, and every call reports that instead of failing.

export interface CatalogEntry {
    name: string;
    file: string;
    printerModel?: string;
    nozzle?: string;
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
}

export interface SliceResult {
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
    /** A Uint8Array argument travels as the raw request body, without JSON encoding. */
    storeModel: (stl: Uint8Array) => call<string>("slicer_store_model", stl),
    slice: (modelPath: string, options: SliceOptions) =>
        call<SliceResult>("slicer_slice", { request: { modelPath, ...options } }),
    saveGcode: (source: string, target: string) => call<void>("slicer_save_gcode", { source, target }),
    /** The dialog plugin's own save dialog; resolves to null when cancelled. */
    askSavePath: (defaultPath: string) =>
        call<string | null>("plugin:dialog|save", {
            options: { defaultPath, filters: [{ name: "G-code", extensions: ["gcode"] }] },
        }),
};

/** Processes and filaments list the printers they suit; an empty list means "any". */
export function compatibleWith(entries: CatalogEntry[], printer: string): CatalogEntry[] {
    return entries.filter((x) => x.compatible.length === 0 || x.compatible.includes(printer));
}

export function formatDuration(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.round((seconds % 3600) / 60);
    return h > 0 ? `${h} u ${m} min` : `${m} min`;
}
