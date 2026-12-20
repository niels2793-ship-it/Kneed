// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// Print settings for one part that differ from the Printen panel's: stored in the node's
// `userData` (so they are saved with the document without a format change) and handed to
// OrcaSlicer as that part's own settings in the 3MF.

import type { IDocument } from "../document";
import { Transaction } from "../foundation";
import type { INode } from "../model";

/** A part's own settings; a missing field follows the Printen panel. */
export interface PartPrintSettings {
    /** Sparse infill density, 0–100 %. */
    infill?: number;
    /** Wall loops, 1–20. */
    walls?: number;
    /** Solid layers on top and at the bottom, 0–50. */
    topLayers?: number;
    bottomLayers?: number;
    /** Supports under this part: 1 on, 0 off. */
    supports?: number;
    /** A brim round this part: 1 on, 0 off. */
    brim?: number;
}

export type PartSettingField = keyof PartPrintSettings;

/** The limits a part's own setting must stay within; a value outside is dropped. */
export const PART_SETTING_LIMITS = {
    infill: { min: 0, max: 100 },
    walls: { min: 1, max: 20 },
    topLayers: { min: 0, max: 50 },
    bottomLayers: { min: 0, max: 50 },
    supports: { min: 0, max: 1 },
    brim: { min: 0, max: 1 },
} as const satisfies Record<PartSettingField, { min: number; max: number }>;

export const PART_SETTING_FIELDS = Object.keys(PART_SETTING_LIMITS) as PartSettingField[];

const keyOf = (field: PartSettingField) => `kneed.print.${field}`;

function within(value: unknown, key: PartSettingField): number | undefined {
    if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
    const { min, max } = PART_SETTING_LIMITS[key];
    return value >= min && value <= max ? Math.round(value) : undefined;
}

/** The part's own settings; an empty object when it follows the Printen panel. */
export function partPrintSettings(node: INode): PartPrintSettings {
    const settings: PartPrintSettings = {};
    for (const field of PART_SETTING_FIELDS) {
        const value = within(node.userData.get(keyOf(field)), field);
        if (value !== undefined) settings[field] = value;
    }
    return settings;
}

export function hasPartPrintSettings(node: INode): boolean {
    return Object.keys(partPrintSettings(node)).length > 0;
}

/**
 * Gives `nodes` these settings in one undoable step. A field set to `null` returns to the
 * Printen panel's value; a field left out stays as it is.
 */
export function setPartPrintSettings(
    document: IDocument,
    nodes: INode[],
    settings: { [K in PartSettingField]?: number | null },
): void {
    Transaction.execute(document, "part print settings", () => {
        for (const node of nodes) {
            let data = node.userData;
            for (const field of PART_SETTING_FIELDS) {
                const value = settings[field];
                if (value === undefined) continue;
                const kept = value === null ? undefined : within(value, field);
                data = kept === undefined ? data.without(keyOf(field)) : data.with(keyOf(field), kept);
            }
            if (data !== node.userData) node.userData = data;
        }
    });
}

/** The part's settings as OrcaSlicer's per-part keys in a 3MF's model_settings.config. */
export function orcaPartSettings(settings: PartPrintSettings): Record<string, string> {
    const orca: Record<string, string> = {};
    if (settings.infill !== undefined) orca["sparse_infill_density"] = `${settings.infill}%`;
    if (settings.walls !== undefined) orca["wall_loops"] = String(settings.walls);
    if (settings.topLayers !== undefined) orca["top_shell_layers"] = String(settings.topLayers);
    if (settings.bottomLayers !== undefined) orca["bottom_shell_layers"] = String(settings.bottomLayers);
    if (settings.supports !== undefined) orca["enable_support"] = String(settings.supports);
    if (settings.brim !== undefined) orca["brim_type"] = settings.brim === 1 ? "outer_only" : "no_brim";
    return orca;
}
