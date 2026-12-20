// Part of the Kneed project, under the AGPL-3.0 License.
//
// The user's own print profiles: everything chosen under Printinstellingen and Filament, kept
// under a name so it comes back with one click. Stored on this computer, beside the settings.

import type { PrintSettings } from "./printSettings";

export const USER_PRESETS_KEY = "kneed.print.presets";
export const MAX_USER_PRESETS = 40;
export const MAX_PRESET_NAME = 40;

/** What a profile holds. The printer, the price and the plate's own choices are not part of it. */
export const PRESET_FIELDS = [
    "process",
    "filament",
    "infillPercent",
    "infillPattern",
    "walls",
    "supports",
    "treeSupports",
    "supportsOnBedOnly",
    "brim",
    "seam",
    "ironing",
    "vase",
    "fuzzySkin",
    "processOverrides",
    "filamentOverrides",
    "printerOverrides",
] as const satisfies readonly (keyof PrintSettings)[];

export type PresetSettings = Pick<PrintSettings, (typeof PRESET_FIELDS)[number]>;

export interface UserPreset {
    name: string;
    settings: Partial<PresetSettings>;
}

const isEmpty = (value: unknown) =>
    value === undefined ||
    value === null ||
    value === "" ||
    value === false ||
    (typeof value === "object" && Object.keys(value as object).length === 0);

/** The part of `settings` a profile keeps; an unset or empty field is left out. */
export function presetSettings(settings: Partial<PrintSettings>): Partial<PresetSettings> {
    const kept: Record<string, unknown> = {};
    for (const field of PRESET_FIELDS) if (!isEmpty(settings[field])) kept[field] = settings[field];
    return kept as Partial<PresetSettings>;
}

/** What to write over the settings to put a profile in force: a field it lacks is cleared. */
export function presetChanges(preset: UserPreset): Partial<PrintSettings> {
    const changes: Partial<PrintSettings> = {};
    for (const field of PRESET_FIELDS) Object.assign(changes, { [field]: preset.settings[field] });
    // these always hold a value
    changes.infillPercent ??= 15;
    changes.supports ??= false;
    changes.brim ??= false;
    changes.process ??= "";
    changes.filament ??= "";
    return changes;
}

function sorted(value: unknown): unknown {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    return Object.fromEntries(entries.map(([key, item]) => [key, sorted(item)]));
}

const fingerprint = (settings: Partial<PrintSettings>) =>
    JSON.stringify(
        sorted({ ...presetSettings(presetChanges({ name: "", settings: presetSettings(settings) })) }),
    );

/** The profile that is in force exactly as it was saved, if any. */
export function matchingPreset(presets: UserPreset[], settings: PrintSettings): UserPreset | undefined {
    const now = fingerprint(settings);
    return presets.find((preset) => fingerprint(preset.settings) === now);
}

export function cleanPresetName(name: string): string {
    return name.replace(/\s+/g, " ").trim().slice(0, MAX_PRESET_NAME);
}

export function loadUserPresets(): UserPreset[] {
    try {
        const stored: unknown = JSON.parse(localStorage.getItem(USER_PRESETS_KEY) ?? "[]");
        if (!Array.isArray(stored)) return [];
        return stored
            .filter(
                (item): item is UserPreset =>
                    typeof item?.name === "string" &&
                    typeof item?.settings === "object" &&
                    item.settings !== null,
            )
            .map((item) => ({ name: cleanPresetName(item.name), settings: presetSettings(item.settings) }))
            .filter((item) => item.name !== "")
            .slice(0, MAX_USER_PRESETS);
    } catch {
        return [];
    }
}

function store(presets: UserPreset[]) {
    localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(presets));
}

/**
 * Keeps the settings under `name` (a profile of that name is replaced) and returns the list,
 * sorted by name; undefined when the name is empty or the list is full.
 */
export function saveUserPreset(name: string, settings: PrintSettings): UserPreset[] | undefined {
    const clean = cleanPresetName(name);
    if (clean === "") return undefined;
    const others = loadUserPresets().filter((preset) => preset.name.toLowerCase() !== clean.toLowerCase());
    if (others.length >= MAX_USER_PRESETS) return undefined;
    const presets = [...others, { name: clean, settings: presetSettings(settings) }].sort((a, b) =>
        a.name.localeCompare(b.name),
    );
    store(presets);
    return presets;
}

export function deleteUserPreset(name: string): UserPreset[] {
    const presets = loadUserPresets().filter((preset) => preset.name !== name);
    store(presets);
    return presets;
}
