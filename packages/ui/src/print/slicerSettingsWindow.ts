// Part of the Kneed project, under the AGPL-3.0 License.
//
// "Alle instellingen": every slicer setting under the tabs OrcaSlicer and Creality Print use.
// It shows the value in force (the chosen profile, with the panel's own controls on top) and
// keeps what the user changes as overrides that are written over the profile when slicing.

import {
    I18n,
    Localize,
    normalizeSlicerValue,
    profileValue,
    SLICER_SETTING_TABS,
    type SlicerSetting,
    type SlicerSettingGroup,
    type SlicerSettingTab,
} from "@chili3d/core";
import { button, div, input, span } from "@chili3d/element";
import style from "./slicerSettingsWindow.module.css";

export interface SlicerSettingsSource {
    /** The chosen quality profile, as OrcaSlicer reads it; undefined when it could not be read. */
    process?: Record<string, unknown>;
    filament?: Record<string, unknown>;
    /** What the panel's own controls write over the quality profile. */
    panel: Record<string, string>;
    processOverrides: Record<string, string>;
    filamentOverrides: Record<string, string>;
    /** Called on every change, with the overrides as they now stand. */
    onChange: (process: Record<string, string>, filament: Record<string, string>) => void;
}

const dutch = () => I18n.currentLanguage().toLowerCase().startsWith("nl");
const named = (item: { nl: string; en: string }) => (dutch() ? item.nl : item.en);

/** A profile says "nil" where the printer's own value applies. */
const NIL = "nil";

export class SlicerSettingsWindow {
    private readonly dialog = document.createElement("dialog");
    private readonly body = div({ className: style.body });
    private readonly tabs = div({ className: style.tabs });
    private readonly count = span({ className: style.count });
    private readonly search = input({ className: style.search, type: "search" });
    private tab: SlicerSettingTab = SLICER_SETTING_TABS[0];
    private readonly process: Record<string, string>;
    private readonly filament: Record<string, string>;

    constructor(private readonly source: SlicerSettingsSource) {
        this.process = { ...source.processOverrides };
        this.filament = { ...source.filamentOverrides };
        this.dialog.className = style.window;
        this.search.placeholder = I18n.translate("print.allSettings.search");
        this.search.oninput = () => this.render();
        // typing a number must not fire the app's hotkeys
        this.dialog.addEventListener("keydown", (e) => e.stopPropagation());
        this.dialog.addEventListener("close", () => this.dialog.remove());
        this.dialog.append(
            this.header(),
            div({ className: style.main }, this.tabs, this.body),
            this.footer(),
        );
    }

    open(host: HTMLElement = document.body) {
        host.append(this.dialog);
        this.render();
        this.dialog.showModal();
    }

    private header() {
        return div(
            { className: style.header },
            div(
                { className: style.titles },
                span({ className: style.title, textContent: new Localize("print.allSettings") }),
                span({ className: style.hint, textContent: new Localize("print.allSettings.hint") }),
            ),
            this.search,
        );
    }

    private footer() {
        return div(
            { className: style.footer },
            this.count,
            button({
                className: style.secondary,
                textContent: new Localize("print.allSettings.reset"),
                onclick: () => this.resetAll(),
            }),
            button({
                className: style.primary,
                textContent: new Localize("print.allSettings.close"),
                onclick: () => this.dialog.close(),
            }),
        );
    }

    private overridesOf(setting: SlicerSetting) {
        return setting.profile === "filament" ? this.filament : this.process;
    }

    /** The value in force without the user's change: the profile's, or the panel's over it. */
    private baseValue(setting: SlicerSetting): string | undefined {
        if (setting.profile === "filament") return profileValue(this.source.filament, setting.key);
        return this.source.panel[setting.key] ?? profileValue(this.source.process, setting.key);
    }

    /** A setting the chosen profile does not have cannot be changed, so it is not offered. */
    private offered(setting: SlicerSetting): boolean {
        const profile = setting.profile === "filament" ? this.source.filament : this.source.process;
        return profile === undefined || setting.key in profile;
    }

    private matches(setting: SlicerSetting, words: string): boolean {
        if (!words) return true;
        return `${setting.nl} ${setting.en} ${setting.key}`.toLowerCase().includes(words);
    }

    private render() {
        const words = this.search.value.trim().toLowerCase();
        this.renderTabs(words);
        const tabs = words ? SLICER_SETTING_TABS : [this.tab];
        const groups = tabs.flatMap((tab) => tab.groups.map((group) => this.group(group, words, tab)));
        const shown = groups.filter((group): group is HTMLElement => group !== undefined);
        this.body.replaceChildren(
            ...(shown.length > 0
                ? shown
                : [div({ className: style.none, textContent: new Localize("print.allSettings.none") })]),
        );
        this.renderCount();
    }

    private renderTabs(words: string) {
        this.tabs.replaceChildren(
            ...SLICER_SETTING_TABS.map((tab) => {
                const changed = this.changedIn(tab);
                const item = button(
                    {
                        className: style.tab,
                        onclick: () => {
                            this.tab = tab;
                            this.search.value = "";
                            this.render();
                        },
                    },
                    span({ textContent: named(tab) }),
                    ...(changed > 0 ? [span({ className: style.badge, textContent: String(changed) })] : []),
                );
                item.classList.toggle(style.current, !words && tab === this.tab);
                return item;
            }),
        );
    }

    private changedIn(tab: SlicerSettingTab): number {
        return tab.groups
            .flatMap((group) => group.settings)
            .filter((setting) => this.overridesOf(setting)[setting.key] !== undefined).length;
    }

    private renderCount() {
        const changed = Object.keys(this.process).length + Object.keys(this.filament).length;
        this.count.textContent = changed > 0 ? I18n.translate("print.allSettings.changed{0}", changed) : "";
    }

    private group(group: SlicerSettingGroup, words: string, tab: SlicerSettingTab): HTMLElement | undefined {
        const rows = group.settings
            .filter((setting) => this.offered(setting) && this.matches(setting, words))
            .map((setting) => this.row(setting));
        if (rows.length === 0) return undefined;
        const title = words ? `${named(tab)} · ${named(group)}` : named(group);
        return div(
            { className: style.group },
            div({ className: style.groupTitle, textContent: title }),
            ...rows,
        );
    }

    private row(setting: SlicerSetting): HTMLElement {
        const overridden = this.overridesOf(setting)[setting.key] !== undefined;
        const reset = button({
            className: style.reset,
            textContent: "↺",
            title: new Localize("print.allSettings.resetOne"),
            onclick: () => this.change(setting, undefined, true),
        });
        reset.hidden = !overridden;
        const row = div(
            { className: style.row, title: setting.key },
            span({ className: style.label, textContent: named(setting) }),
            this.control(setting),
            span({ className: style.unit, textContent: setting.unit ?? "" }),
            reset,
        );
        row.classList.toggle(style.changed, overridden);
        return row;
    }

    private control(setting: SlicerSetting): HTMLElement {
        if (setting.kind === "toggle") return this.toggle(setting);
        if (setting.kind === "choice") return this.choice(setting);
        return this.box(setting);
    }

    private toggle(setting: SlicerSetting): HTMLElement {
        const box = input({ type: "checkbox", className: style.check });
        box.checked = (this.overridesOf(setting)[setting.key] ?? this.baseValue(setting)) === "1";
        box.onchange = () => this.change(setting, box.checked ? "1" : "0", true);
        return box;
    }

    private choice(setting: SlicerSetting): HTMLElement {
        const select = document.createElement("select");
        select.className = style.choice;
        const base = this.baseValue(setting);
        const options = [...(setting.options ?? [])];
        // a profile may hold a value this list does not name: it stays choosable as it is
        if (base !== undefined && !options.some(([value]) => value === base))
            options.unshift([base, base, base]);
        for (const [value, nl, en] of options) select.append(new Option(dutch() ? nl : en, value));
        select.value = this.overridesOf(setting)[setting.key] ?? base ?? "";
        select.onchange = () => this.change(setting, select.value, true);
        return select;
    }

    private box(setting: SlicerSetting): HTMLElement {
        const box = input({ className: style.box, type: "text", inputMode: "decimal" });
        const base = this.baseValue(setting);
        box.placeholder =
            base === undefined || base === NIL ? I18n.translate("print.allSettings.fromPrinter") : base;
        box.value = this.overridesOf(setting)[setting.key] ?? "";
        box.onchange = () => {
            const typed = box.value.trim();
            if (typed === "") return this.change(setting, undefined, true);
            const value = normalizeSlicerValue(setting, typed);
            box.classList.toggle(style.invalid, value === undefined);
            box.title = value === undefined ? I18n.translate("print.allSettings.invalid") : "";
            if (value !== undefined) this.change(setting, value, true);
        };
        return box;
    }

    /** Keeps a change (or drops it, for undefined or the value already in force) and tells the panel. */
    private change(setting: SlicerSetting, value: string | undefined, redraw: boolean) {
        const overrides = this.overridesOf(setting);
        if (value === undefined || value === this.baseValue(setting)) delete overrides[setting.key];
        else overrides[setting.key] = value;
        this.source.onChange({ ...this.process }, { ...this.filament });
        if (redraw) this.render();
    }

    private resetAll() {
        for (const key of Object.keys(this.process)) delete this.process[key];
        for (const key of Object.keys(this.filament)) delete this.filament[key];
        this.source.onChange({}, {});
        this.render();
    }
}
