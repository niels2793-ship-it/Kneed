// Part of the Kneed project, under the AGPL-3.0 License.
//
// The row above the print settings where the user's own profiles live: pick one to put it in
// force, save what is set now under a name, or remove one.

import {
    changePrintSettings,
    deleteUserPreset,
    I18n,
    Localize,
    loadPrintSettings,
    loadUserPresets,
    matchingPreset,
    type PrintSettings,
    presetChanges,
    saveUserPreset,
    type UserPreset,
} from "@chili3d/core";
import { button, div, input, option, select } from "@chili3d/element";
import style from "./presetBar.module.css";

export class PresetBar {
    private presets: UserPreset[] = loadUserPresets();
    private readonly list = select({ className: style.list });
    private readonly nameInput = input({ className: style.name, type: "text", maxLength: 40 });
    private readonly saveRow = div({ className: style.saveRow });
    private readonly note = div({ className: style.note });
    private readonly removeButton = button({
        className: style.icon,
        textContent: "✕",
        title: new Localize("print.preset.delete"),
        onclick: () => this.remove(),
    });
    readonly element = div({ className: style.bar });

    /** `current` gives the settings as the panel shows them now. */
    constructor(private readonly current: () => PrintSettings = loadPrintSettings) {
        this.nameInput.placeholder = I18n.translate("print.preset.name");
        // typing a name must not fire the app's hotkeys
        this.nameInput.addEventListener("keydown", (e) => {
            e.stopPropagation();
            if (e.key === "Enter") this.save();
            if (e.key === "Escape") this.saveRow.hidden = true;
        });
        this.list.onchange = () => this.apply();
        this.saveRow.hidden = true;
        this.saveRow.append(
            this.nameInput,
            button({
                className: style.ok,
                textContent: new Localize("print.preset.saveOk"),
                onclick: () => this.save(),
            }),
        );
        this.element.append(
            div(
                { className: style.row },
                this.list,
                this.removeButton,
                button({
                    className: style.save,
                    textContent: new Localize("print.preset.save"),
                    onclick: () => this.askName(),
                }),
            ),
            this.saveRow,
            this.note,
        );
        this.refresh();
    }

    /** Shows which profile is in force now (none once a setting was changed since). */
    refresh() {
        const current = matchingPreset(this.presets, this.current());
        this.list.replaceChildren(
            option({
                value: "",
                textContent: I18n.translate(
                    this.presets.length > 0 ? "print.preset.none" : "print.preset.empty",
                ),
            }),
            ...this.presets.map((preset) => option({ value: preset.name, textContent: preset.name })),
        );
        this.list.value = current?.name ?? "";
        this.list.disabled = this.presets.length === 0;
        this.removeButton.hidden = current === undefined;
    }

    private apply() {
        const preset = this.presets.find((item) => item.name === this.list.value);
        this.note.textContent = "";
        if (preset) changePrintSettings(presetChanges(preset));
        this.refresh();
    }

    private askName() {
        this.saveRow.hidden = !this.saveRow.hidden;
        if (this.saveRow.hidden) return;
        this.nameInput.value = this.list.value;
        this.nameInput.focus();
        this.nameInput.select();
    }

    private save() {
        const saved = saveUserPreset(this.nameInput.value, this.current());
        if (!saved) {
            this.note.textContent = I18n.translate(
                this.nameInput.value.trim() === "" ? "print.preset.needName" : "print.preset.full",
            );
            return;
        }
        this.presets = saved;
        this.saveRow.hidden = true;
        this.note.textContent = I18n.translate("print.preset.saved");
        this.refresh();
    }

    private remove() {
        if (this.list.value === "") return;
        this.presets = deleteUserPreset(this.list.value);
        this.note.textContent = "";
        this.refresh();
    }
}
