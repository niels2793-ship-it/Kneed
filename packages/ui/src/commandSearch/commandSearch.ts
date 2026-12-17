// Part of the Kneed project, under the AGPL-3.0 License.
//
// Fusion's command search ("S"): type a few letters of a tool's name, pick it with the arrows,
// Enter runs it. It searches the commands the ribbon offers right now, so a sketch tool only
// turns up while a sketch is open.

import {
    type CommandKeys,
    CommandStore,
    Config,
    formatShortcutKey,
    I18n,
    type I18nKeys,
    Localize,
    PubSub,
    type Ribbon,
    type RibbonCommand,
    ShortcutProfiles,
} from "@chili3d/core";
import { createIcon, div, input, span } from "@chili3d/element";
import style from "./commandSearch.module.css";

export interface CommandEntry {
    key: string;
    label: string;
}

const MAX_RESULTS = 8;

/** Every command a visible ribbon tab offers, in ribbon order, each once. */
export function ribbonCommands(ribbon: Pick<Ribbon, "tabs">): string[] {
    const keys = new Set<string>();
    const add = (item: RibbonCommand | string | { command?: string; items?: unknown[] }): void => {
        if (typeof item === "string") {
            keys.add(item);
        } else if (Symbol.iterator in Object(item)) {
            for (const inner of item as Iterable<RibbonCommand>) add(inner);
        } else if ("items" in item && Array.isArray(item.items)) {
            for (const inner of item.items) add(inner as RibbonCommand);
        } else if ("command" in item && typeof item.command === "string") {
            keys.add(item.command);
        }
    };
    for (const tab of ribbon.tabs) {
        if (!tab.visible) continue;
        for (const group of tab.groups) {
            for (const item of group.items) add(item);
        }
    }
    return [...keys];
}

/** Lower case without accents, so "creeer" finds "Creëer". */
export function fold(text: string) {
    return text
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase();
}

function score(entry: CommandEntry, query: string): number | undefined {
    const label = fold(entry.label);
    if (label.startsWith(query)) return 0;
    if (label.split(/[\s/()-]+/).some((word) => word.startsWith(query))) return 1;
    if (label.includes(query)) return 2;
    if (fold(entry.key).includes(query)) return 3;
    return undefined;
}

/** Best first: the name starts with the query, then a word in it does, then it holds it anywhere. */
export function rankCommands(entries: CommandEntry[], query: string, limit = MAX_RESULTS): CommandEntry[] {
    const wanted = fold(query.trim());
    const scored = entries
        .map((entry) => ({ entry, rank: wanted === "" ? 0 : score(entry, wanted) }))
        .filter((x): x is { entry: CommandEntry; rank: number } => x.rank !== undefined);
    scored.sort((a, b) => a.rank - b.rank || a.entry.label.localeCompare(b.entry.label));
    return scored.slice(0, limit).map((x) => x.entry);
}

/** The ribbon's commands with their names in the user's language; one row per name. */
export function commandEntries(ribbon: Pick<Ribbon, "tabs">): CommandEntry[] {
    const byLabel = new Map<string, CommandEntry>();
    for (const key of ribbonCommands(ribbon)) {
        if (CommandStore.getComandData(key) === undefined) continue;
        const label = I18n.translate(`command.${key}` as I18nKeys);
        if (label === "" || label.startsWith("command.") || byLabel.has(label)) continue;
        byLabel.set(label, { key, label });
    }
    return [...byLabel.values()];
}

function shortcutOf(key: string) {
    const keys = ShortcutProfiles[Config.instance.navigation3D]?.[key as CommandKeys];
    if (keys === undefined) return "";
    return (Array.isArray(keys) ? keys : [keys])
        .map(formatShortcutKey)
        .sort((a, b) => a.length - b.length)[0];
}

/** The search box itself; one at a time, closed by Escape, a click outside or running a command. */
export class CommandSearch {
    private static current?: CommandSearch;
    private readonly root: HTMLElement;
    private readonly field = input({ className: style.field, type: "text", spellcheck: false });
    private readonly list = div({ className: style.list });
    private results: CommandEntry[] = [];
    private active = 0;

    static toggle(ribbon: Pick<Ribbon, "tabs">, host: HTMLElement = document.body) {
        if (CommandSearch.current) {
            CommandSearch.current.close();
            return;
        }
        CommandSearch.current = new CommandSearch(commandEntries(ribbon), host);
    }

    private constructor(
        private readonly entries: CommandEntry[],
        host: HTMLElement,
    ) {
        this.field.placeholder = I18n.translate("commandSearch.placeholder");
        this.root = div(
            { className: style.backdrop, onpointerdown: (e) => e.target === this.root && this.close() },
            div({ className: style.panel }, this.field, this.list),
        );
        this.field.addEventListener("input", () => this.update());
        this.field.addEventListener("keydown", this.onKey);
        host.append(this.root);
        this.update();
        this.field.focus();
    }

    private readonly onKey = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
            this.close();
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            this.active = (this.active + step + this.results.length) % Math.max(this.results.length, 1);
            this.render();
        } else if (e.key === "Enter") {
            e.preventDefault();
            const chosen = this.results[this.active];
            if (chosen) this.run(chosen);
        }
    };

    private update() {
        this.results = rankCommands(this.entries, this.field.value);
        this.active = 0;
        this.render();
    }

    private render() {
        if (this.results.length === 0) {
            this.list.replaceChildren(
                div({ className: style.none, textContent: new Localize("commandSearch.none") }),
            );
            return;
        }
        this.list.replaceChildren(...this.results.map((entry, i) => this.row(entry, i === this.active)));
    }

    private row(entry: CommandEntry, active: boolean) {
        const data = CommandStore.getComandData(entry.key);
        const icon = data ? createIcon(data.icon) : span();
        icon.classList.add(style.icon);
        return div(
            {
                className: active ? `${style.row} ${style.active}` : style.row,
                onpointerdown: (e) => {
                    e.preventDefault();
                    this.run(entry);
                },
            },
            icon,
            span({ className: style.label, textContent: entry.label }),
            span({ className: style.key, textContent: shortcutOf(entry.key) }),
        );
    }

    private run(entry: CommandEntry) {
        this.close();
        PubSub.default.pub("executeCommand", entry.key as CommandKeys);
    }

    close() {
        this.root.remove();
        if (CommandSearch.current === this) CommandSearch.current = undefined;
    }
}
