// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { I18N_KEYS, I18n, type I18nKeys, type IHistoryRecord, PubSub } from "@chili3d/core";

const KEYS: ReadonlySet<string> = new Set(I18N_KEYS);
const isKey = (key: string): key is I18nKeys => KEYS.has(key);

/**
 * The tool a history record came from, in the user's language — "Extruderen" for the record a
 * command wrote as "excute feature.extrude". Undefined when the record names no known command
 * (an internal edit such as "reselect edges"), so the message stays generic.
 */
export function historyLabel(name: string | undefined): string | undefined {
    if (name === undefined) return undefined;
    const key = name.replace(/^(excute|execute) /, "");
    const commandKey = `command.${key}`;
    if (isKey(commandKey)) return I18n.translate(commandKey);
    return isKey(key) ? I18n.translate(key) : undefined;
}

/** "Ongedaan: Extruderen" / "Opnieuw: Extruderen", as Shapr3D confirms what a step took back. */
export function announceHistoryStep(kind: "undone" | "redone", record: IHistoryRecord | undefined): void {
    if (record === undefined) return;
    const label = historyLabel(record.name);
    if (label === undefined) {
        PubSub.default.pub("showToast", kind === "undone" ? "toast.undone" : "toast.redone");
    } else {
        PubSub.default.pub("showToast", kind === "undone" ? "toast.undone{0}" : "toast.redone{0}", label);
    }
}
