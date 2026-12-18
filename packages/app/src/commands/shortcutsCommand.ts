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
    /** The command the keys run; absent for a key a running tool reads itself. */
    command?: string;
}

/**
 * One row per name: its keys as shown on screen, sorted by name. Two commands with the same
 * name (the mesh and the parametric fillet are both "Afronden") share one row and list both keys.
 */
export function shortcutRows(
    shortcuts: Partial<Record<string, string | string[]>>,
    translate: (key: I18nKeys) => string,
): ShortcutRow[] {
    const byLabel = new Map<string, ShortcutRow>();
    for (const [command, keys] of Object.entries(shortcuts)) {
        if (keys === undefined) continue;
        const label = translate(`command.${command}` as I18nKeys);
        // a key with no name of its own (an internal command, "__Last_COMMAND__") means nothing to the user
        if (label === "" || label.startsWith("command.") || label.startsWith("_")) continue;
        const list = (Array.isArray(keys) ? keys : [keys]).map(formatShortcutKey);
        const row = byLabel.get(label);
        if (row === undefined) {
            byLabel.set(label, { keys: list.join(" / "), label, command });
        } else {
            // the plain key first: "F / Shift+F" reads better than the other way round
            const all = [...row.keys.split(" / "), ...list].sort((a, b) => a.length - b.length);
            row.keys = [...new Set(all)].join(" / ");
        }
    }
    return [...byLabel.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** The overview's sections, in the order a new user meets them. */
export const SHORTCUT_GROUPS = ["sketch", "shape", "move", "view", "general"] as const;
export type ShortcutGroup = (typeof SHORTCUT_GROUPS)[number];

const SKETCH_COMMANDS = new Set([
    "create.line",
    "create.rect",
    "create.circle",
    "sketch.drawArc",
    "sketch.create",
    "modify.trim",
    "create.offset",
]);
const MOVE_COMMANDS = new Set([
    "modify.moveArrows",
    "modify.move",
    "modify.rotate",
    "modify.arrayArrows",
    "modify.duplicate",
]);
const VIEW_COMMANDS = new Set(["edit.hideSelected", "edit.showAll", "edit.isolate", "measure.length"]);

/** Which section a command's keys belong in. */
export function shortcutGroup(command: string): ShortcutGroup {
    if (SKETCH_COMMANDS.has(command)) return "sketch";
    if (MOVE_COMMANDS.has(command)) return "move";
    if (VIEW_COMMANDS.has(command) || command.startsWith("view.")) return "view";
    if (/^(feature|boolean|create|modify)\./.test(command) && command !== "modify.deleteNode") return "shape";
    return "general";
}

/** The rows sorted into their sections, empty sections left out. */
export function groupShortcutRows(rows: ShortcutRow[]): [ShortcutGroup, ShortcutRow[]][] {
    return SHORTCUT_GROUPS.map(
        (group) =>
            [group, rows.filter((row) => shortcutGroup(row.command ?? "") === group)] as [
                ShortcutGroup,
                ShortcutRow[],
            ],
    ).filter(([, list]) => list.length > 0);
}

@command({ key: "help.shortcuts", icon: "icon-macro" })
export class ShortcutsCommand implements ICommand {
    async execute(_application: IApplication): Promise<void> {
        const translate = (key: I18nKeys) => I18n.translate(key);
        const rows = shortcutRows(ShortcutProfiles[Config.instance.navigation3D], translate);
        const toolRows = TOOL_KEYS.map(([keys, label]) => ({ keys, label: translate(label) }));
        const sections: [string, ShortcutRow[]][] = [
            ...groupShortcutRows(rows).map(
                ([group, list]) =>
                    [translate(`shortcuts.group.${group}` as I18nKeys), list] as [string, ShortcutRow[]],
            ),
            [translate("shortcuts.group.tool"), toolRows],
        ];
        PubSub.default.pub("showDialog", "command.help.shortcuts", shortcutTable(sections), [
            { content: "common.close" },
        ]);
    }
}

/**
 * Sections into `count` columns of about even height, each in the next shortest column — the
 * order of the sections is kept within every column.
 */
export function balanceColumns<T>(sizes: readonly number[], items: readonly T[], count: number): T[][] {
    const columns: T[][] = Array.from({ length: count }, () => []);
    const heights = new Array<number>(count).fill(0);
    items.forEach((item, i) => {
        const shortest = heights.indexOf(Math.min(...heights));
        columns[shortest].push(item);
        heights[shortest] += sizes[i];
    });
    return columns.filter((column) => column.length > 0);
}

const SHORTCUT_COLUMNS = 3;

function shortcutTable(sections: [string, ShortcutRow[]][]): HTMLElement {
    const table = document.createElement("div");
    // the sections side by side, so the whole list fits without scrolling
    table.style.cssText =
        "display:flex;gap:40px;align-items:flex-start;max-height:70vh;overflow:auto;padding:4px 8px;outline:none";
    // a heading weighs about two rows
    const sizes = sections.map(([, rows]) => rows.length + 2);
    for (const column of balanceColumns(sizes, sections, SHORTCUT_COLUMNS)) {
        const div = document.createElement("div");
        div.style.cssText = "min-width:220px";
        for (const [title, rows] of column) div.append(shortcutSection(title, rows));
        table.append(div);
    }
    return table;
}

function shortcutSection(title: string, rows: ShortcutRow[]): HTMLElement {
    const section = document.createElement("div");
    section.style.cssText = "margin-bottom:18px";
    const heading = document.createElement("div");
    heading.textContent = title;
    heading.style.cssText =
        "font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;" +
        "color:var(--foreground-muted-color);margin-bottom:8px";
    const table = document.createElement("div");
    table.style.cssText = "display:grid;grid-template-columns:auto 1fr;align-items:center;gap:6px 14px";
    section.append(heading, table);
    for (const row of rows) {
        const label = document.createElement("span");
        label.textContent = row.label;
        table.append(keyCaps(row.keys), label);
    }
    return section;
}

/**
 * The keys of one row, each on a cap of its own: "/" and "Ctrl+F" joined into one string
 * read as "/ / Ctrl+F". The alternatives sit side by side, a thin gap apart.
 */
export function keyCaps(keys: string): HTMLElement {
    const caps = document.createElement("span");
    caps.style.cssText = "justify-self:start;display:flex;gap:4px;flex-wrap:nowrap";
    for (const key of keys.split(" / ")) {
        const cap = document.createElement("kbd");
        cap.textContent = key;
        // a key cap, so the keys read apart from their names
        cap.style.cssText =
            "font-family:inherit;font-size:12px;font-weight:600;white-space:nowrap;" +
            "padding:2px 7px;border-radius:5px;border:1px solid var(--border-color);" +
            "border-bottom-width:2px;background:var(--background-color)";
        caps.append(cap);
    }
    return caps;
}
