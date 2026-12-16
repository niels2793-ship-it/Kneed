// Part of the Kneed project, under the AGPL-3.0 License.
//
// The keyboard shortcuts at a glance, as Fusion and Shapr3D list theirs: every key of the
// active profile with what it does, plus the keys that only work while a tool is running.

import {
    Config,
    command,
    formatShortcutKey,
    I18n,
    type I18nKeys,
    type IApplication,
    type ICommand,
    PubSub,
    ShortcutProfiles,
} from "@chili3d/core";

/** Keys a running tool reads itself; they belong to no command, so the profile cannot list them. */
const TOOL_KEYS: readonly [string, I18nKeys][] = [
    ["Tab", "shortcuts.tab"],
    ["Enter", "shortcuts.enter"],
    ["Escape", "shortcuts.escape"],
    ["A", "shortcuts.lineArc"],
    ["Alt", "shortcuts.noGrid"],
];

export interface ShortcutRow {
    keys: string;
    label: string;
}

/** One row per command with a key: its keys as shown on screen and its name, sorted by name. */
export function shortcutRows(
    shortcuts: Partial<Record<string, string | string[]>>,
    translate: (key: I18nKeys) => string,
): ShortcutRow[] {
    const rows: ShortcutRow[] = [];
    for (const [command, keys] of Object.entries(shortcuts)) {
        if (keys === undefined) continue;
        const label = translate(`command.${command}` as I18nKeys);
        // a key with no name of its own (an internal command, "__Last_COMMAND__") means nothing to the user
        if (label === "" || label.startsWith("command.") || label.startsWith("_")) continue;
        const list = Array.isArray(keys) ? keys : [keys];
        rows.push({ keys: list.map(formatShortcutKey).join(" / "), label });
    }
    return rows.sort((a, b) => a.label.localeCompare(b.label));
}

@command({ key: "help.shortcuts", icon: "icon-macro" })
export class ShortcutsCommand implements ICommand {
    async execute(_application: IApplication): Promise<void> {
        const translate = (key: I18nKeys) => I18n.translate(key);
        const rows = shortcutRows(ShortcutProfiles[Config.instance.navigation3D], translate);
        const toolRows = TOOL_KEYS.map(([keys, label]) => ({ keys, label: translate(label) }));
        PubSub.default.pub("showDialog", "command.help.shortcuts", shortcutTable([...rows, ...toolRows]), [
            { content: "common.close" },
        ]);
    }
}

function shortcutTable(rows: ShortcutRow[]): HTMLElement {
    const table = document.createElement("div");
    table.style.cssText =
        "display:grid;grid-template-columns:auto 1fr;align-items:center;gap:6px 18px;max-height:60vh;" +
        "overflow:auto;padding:4px 8px;outline:none;min-width:380px";
    for (const row of rows) {
        const keys = document.createElement("kbd");
        keys.textContent = row.keys;
        // a key cap, so the keys read apart from their names
        keys.style.cssText =
            "justify-self:start;font-family:inherit;font-size:12px;font-weight:600;white-space:nowrap;" +
            "padding:2px 7px;border-radius:5px;border:1px solid var(--border-color);" +
            "border-bottom-width:2px;background:var(--background-color)";
        const label = document.createElement("span");
        label.textContent = row.label;
        table.append(keys, label);
    }
    return table;
}
