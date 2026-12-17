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
    const named = namedRecordKey(name);
    if (named !== undefined) return I18n.translate(named);
    const key = name.replace(/^(excute|execute) /, "");
    // a feature's own type ("fillet") names it as well as its command ("feature.fillet") does
    for (const candidate of [`command.${key}`, `command.feature.${key}`, key]) {
        if (isKey(candidate)) return I18n.translate(candidate);
    }
    return undefined;
}

/**
 * The records written under a plain name rather than a command's: the assistant's edits, and the
 * panel and tree edits the user makes by hand. Names no table entry covers stay generic.
 */
const NAMED_RECORDS: Readonly<Record<string, I18nKeys>> = {
    run_parametric: "command.ai.toggleChat",
    make_box: "command.ai.toggleChat",
    make_bolt: "command.ai.toggleChat",
    make_hinge: "command.ai.toggleChat",
    delete: "common.delete",
    "change color": "common.color",
    "colour parts": "common.color",
    "paint bucket": "common.color",
    "change material": "common.material",
    "add face material": "common.material",
    "remove face material": "common.material",
    "clear face material": "common.material",
    "create sketch": "command.sketch.create",
    "edit sketch": "command.sketch.enter",
    Array: "command.modify.array",
    "move node": "command.modify.moveArrows",
    "create group": "command.create.group",
    "create plane": "command.feature.plane",
    "rename feature": "command.edit.rename",
    "edit variables": "command.feature.variable",
    "set suppress variable": "command.feature.variable",
};

function namedRecordKey(name: string): I18nKeys | undefined {
    // every edit the assistant makes is written "AI …": it answers to the assistant's name
    if (name.startsWith("AI ")) return "command.ai.toggleChat";
    return Object.hasOwn(NAMED_RECORDS, name) ? NAMED_RECORDS[name] : undefined;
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
