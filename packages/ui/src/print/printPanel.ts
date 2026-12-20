// Part of the Kneed project, under the AGPL-3.0 License.
//
// The "Printen" panel: pick a printer, quality and filament, slice every visible solid of the
// active document with the bundled OrcaSlicer and save the G-code.

import {
    type CommandKeys,
    checkStl,
    copiesPerBed,
    dropOverruledOverrides,
    filamentCost,
    fitsBed,
    floatingParts,
    getCurrentApplication,
    hasPartPrintSettings,
    I18n,
    type I18nKeys,
    INFILL_PATTERNS,
    Localize,
    loadPrintSettings,
    matchLayerHeight,
    matchMaterial,
    needsSupports,
    orcaPartSettings,
    overhangTriangles,
    PRINT_SETTINGS_EVENT,
    type PrintSettings,
    PubSub,
    panelProcessValues,
    partPrintSettings,
    printableNodes,
    publishBed,
    publishOverhang,
    publishThinWalls,
    SEAM_POSITIONS,
    SLICE_DONE_EVENT,
    SLICE_REQUEST_EVENT,
    type SliceDone,
    type SliceSummary,
    slicerOverrides,
    storedBed,
    storePrintSettings,
    storeSliceSummary,
    supportModifiers,
    thinWalls,
    towerStepsOf,
} from "@chili3d/core";
import { button, div, input, label, option, select, span } from "@chili3d/element";
import { ColorSlots, nodeColor } from "./colorSlots";
import { type GcodeLayer, parseGcode } from "./gcode";
import { GcodePreview } from "./gcodePreview";
import { showLayerView } from "./layerView";
import { NetworkSend } from "./networkSend";
import { PlateParts } from "./plateParts";
import { PlatePicker } from "./platePicker";
import { PlatePlacement } from "./platePlacement";
import { PresetBar } from "./presetBar";
import { PrintHistoryView } from "./printHistoryView";
import style from "./printPanel.module.css";
import {
    bedSize,
    type CatalogEntry,
    compatibleWith,
    formatDuration,
    isDesktop,
    parsePauseHeights,
    parseWalls,
    type SliceResult,
    Slicer,
    type SlicerCatalog,
} from "./slicer";
import { SlicerSettingsView } from "./slicerSettingsView";
import { build3mf, type ColorPart } from "./threeMf";
import { modelThumbnails } from "./thumbnails";

/** Paints (or, with none, clears) the overhangs in the 3D view and redraws it. */
function showOverhang(triangles: Float32Array | undefined) {
    publishOverhang(triangles);
    getCurrentApplication().activeView?.update();
}
export class PrintPanel extends HTMLElement {
    private settings = loadPrintSettings();
    private catalog?: SlicerCatalog;
    private lastResult?: SliceResult;
    private readonly printerSelect = select({ className: style.select });
    private readonly processSelect = select({ className: style.select });
    private readonly filamentSelect = select({ className: style.select });
    private readonly infillInput = input({ className: style.number, type: "number", min: "0", max: "100" });
    private readonly priceInput = input({ className: style.number, type: "number", min: "0", step: "0.5" });
    private readonly copiesInput = input({ className: style.number, type: "number", min: "1", max: "50" });
    private readonly patternSelect = select(
        { className: style.select },
        option({ value: "", textContent: new Localize("print.pattern.profile") }),
        ...INFILL_PATTERNS.map((pattern) =>
            option({ value: pattern, textContent: new Localize(`print.pattern.${pattern}`) }),
        ),
    );
    private readonly seamSelect = select(
        { className: style.select },
        option({ value: "", textContent: new Localize("print.pattern.profile") }),
        ...SEAM_POSITIONS.map((seam) =>
            option({ value: seam, textContent: new Localize(`print.seam.${seam}`) }),
        ),
    );
    private readonly onBedInput = input({ type: "checkbox" });
    private readonly wallsInput = input({ className: style.number, type: "number", min: "1", max: "10" });
    private readonly pauseInput = input({ className: style.number, type: "text" });
    private readonly supportsInput = input({ type: "checkbox" });
    private readonly brimInput = input({ type: "checkbox" });
    private readonly orientInput = input({ type: "checkbox" });
    private readonly ironingInput = input({ type: "checkbox" });
    private readonly vaseInput = input({ type: "checkbox" });
    private readonly treeInput = input({ type: "checkbox" });
    private readonly fuzzyInput = input({ type: "checkbox" });
    private readonly overhangInput = input({ type: "checkbox" });
    private readonly multiColorInput = input({ type: "checkbox" });
    private readonly colorSlots = new ColorSlots();
    private readonly presetBar: PresetBar = new PresetBar(() => this.shownSettings());
    private readonly sliceButton = button({ className: style.primary });
    /** Every slicer setting under its tab, with the everyday ones under the first. */
    private readonly settingsView = new SlicerSettingsView(this.basics());
    /** The profiles read so far, by file: a tab switch must not go back to the disk. */
    private readonly profiles = new Map<string, Promise<Record<string, unknown> | undefined>>();
    private readonly saveButton = button({ className: style.secondary });
    private readonly previewButton = button({ className: style.secondary });
    private previewLayers?: GcodeLayer[];
    private readonly message = div({ className: style.message });
    private readonly result = div({ className: style.result });
    private readonly warning = div({ className: style.warning });
    private readonly network = new NetworkSend();
    private readonly loaded: Promise<void>;

    constructor() {
        super();
        this.className = style.root;
        this.append(
            div(
                { className: style.scroll },
                this.form(),
                this.warning,
                this.result,
                this.message,
                this.network,
                new PrintHistoryView(),
            ),
            this.actions(),
        );
        this.wire();
        this.loaded = this.load();
    }

    /** Closing the panel takes its red overhangs out of the view with it. */
    disconnectedCallback() {
        window.removeEventListener(PRINT_SETTINGS_EVENT, this.onOutsideChange);
        window.removeEventListener(SLICE_REQUEST_EVENT, this.onSliceRequest);
        showOverhang(undefined);
        publishThinWalls(undefined);
        showLayerView(undefined);
    }

    connectedCallback() {
        window.addEventListener(PRINT_SETTINGS_EVENT, this.onOutsideChange);
        window.addEventListener(SLICE_REQUEST_EVENT, this.onSliceRequest);
    }

    /** The assistant asked for a slice: run it as the button would, then say how it went. */
    private readonly onSliceRequest = async () => {
        await this.loaded;
        if (!this.sliceButton.disabled) await this.slice();
        const failure = [this.warning.textContent, this.message.textContent].filter(Boolean).join(" ");
        const done: SliceDone = this.lastResult ? {} : { error: failure || "Slicing did not succeed." };
        window.dispatchEvent(new CustomEvent(SLICE_DONE_EVENT, { detail: done }));
    };

    /** The assistant changed the settings: show them, and resolve a material it named. */
    private readonly onOutsideChange = () => {
        this.settings = loadPrintSettings();
        this.showSettings();
        if (this.catalog) this.fillPrinters();
    };

    /**
     * What a slicer offers above its settings: lay the parts out, lay one on a flat side, set
     * them down — the same commands as under Ontwerpen's "Meer", within reach while printing.
     */
    private bedTools() {
        const tool = (key: CommandKeys) =>
            button({
                className: style.bedTool,
                textContent: new Localize(`command.${key}` as I18nKeys),
                onclick: () => PubSub.default.pub("executeCommand", key),
            });
        return div(
            { className: style.bedTools },
            tool("modify.arrangeOnBed"),
            tool("modify.layFlat"),
            tool("modify.dropToBed"),
            tool("modify.turnOnBed"),
        );
    }

    private field(title: I18nKeys, control: HTMLElement) {
        return label({ className: style.field }, span({ textContent: new Localize(title) }), control);
    }

    private checkbox(title: I18nKeys, control: HTMLInputElement) {
        return label({ className: style.check }, control, span({ textContent: new Localize(title) }));
    }

    private form() {
        return div(
            { className: style.form },
            this.section("print.section.plate", this.bedTools(), new PlatePicker()),
            this.section("print.section.parts", new PlateParts(), new PlatePlacement()),
            this.section("print.section.printer", this.printerSelect),
            this.section(
                "print.section.filament",
                this.filamentSelect,
                this.checkbox("print.multiColor", this.multiColorInput),
                this.colorSlots,
            ),
            this.section("print.section.presets", this.presetBar.element),
            this.section("print.section.process", this.processSelect, this.settingsView.element),
        );
    }

    /** One block of the slicer's sidebar, as OrcaSlicer and Creality Print lay theirs out. */
    private section(title: I18nKeys, ...content: HTMLElement[]) {
        return div(
            { className: style.section },
            div({ className: style.sectionTitle, textContent: new Localize(title) }),
            ...content,
        );
    }

    /** Slicen stays at the bottom of the panel, however far the settings above it scroll. */
    private actions() {
        this.sliceButton.append(span({ textContent: new Localize("print.slice") }));
        this.saveButton.append(span({ textContent: new Localize("print.saveGcode") }));
        this.saveButton.disabled = true;
        this.previewButton.append(span({ textContent: new Localize("print.preview") }));
        this.previewButton.disabled = true;
        return div(
            { className: style.actions },
            this.sliceButton,
            div({ className: style.buttons }, this.previewButton, this.saveButton),
        );
    }

    /** The first tab: what most prints need, without opening the long lists beside it. */
    private basics() {
        return div(
            { className: style.basics },
            this.field("print.infill", this.infillInput),
            this.field("print.infillPattern", this.patternSelect),
            this.field("print.walls", this.wallsInput),
            this.checkbox("print.supports", this.supportsInput),
            this.checkbox("print.treeSupports", this.treeInput),
            this.checkbox("print.supportsOnBedOnly", this.onBedInput),
            this.checkbox("print.brim", this.brimInput),
            this.field("print.seam", this.seamSelect),
            this.checkbox("print.ironing", this.ironingInput),
            this.checkbox("print.vase", this.vaseInput),
            this.checkbox("print.fuzzySkin", this.fuzzyInput),
            this.field("print.copies", this.copiesInput),
            this.checkbox("print.autoOrient", this.orientInput),
            this.checkbox("print.showOverhang", this.overhangInput),
            this.field("print.pauseAt", this.pauseInput),
            this.field("print.pricePerKg", this.priceInput),
        );
    }

    private wire() {
        this.printerSelect.onchange = () => {
            this.settings.printer = this.printerSelect.value;
            this.fillDependentLists();
            this.save();
        };
        this.processSelect.onchange = () => this.save();
        this.filamentSelect.onchange = () => this.save();
        this.infillInput.onchange = () => this.save();
        this.copiesInput.onchange = () => this.save();
        this.wallsInput.onchange = () => this.save();
        this.patternSelect.onchange = () => this.save();
        this.seamSelect.onchange = () => this.save();
        this.onBedInput.onchange = () => this.save();
        this.priceInput.onchange = () => {
            this.save();
            if (this.lastResult) this.showResult(this.lastResult);
        };
        this.supportsInput.onchange = () => this.save();
        this.brimInput.onchange = () => this.save();
        this.ironingInput.onchange = () => this.save();
        this.vaseInput.onchange = () => this.save();
        this.treeInput.onchange = () => this.save();
        this.fuzzyInput.onchange = () => this.save();
        this.orientInput.onchange = () => this.save();
        this.multiColorInput.onchange = () => {
            this.save();
            this.refreshColors();
        };
        this.overhangInput.onchange = () => {
            this.save();
            if (!this.settings.showOverhang) showOverhang(undefined);
        };
        this.sliceButton.onclick = () => void this.slice();
        this.saveButton.onclick = () => void this.saveGcode();
        this.previewButton.onclick = () => void this.showPreview();
    }

    private showSettings() {
        void this.showOverrideCount();
        this.infillInput.value = String(this.settings.infillPercent);
        this.priceInput.value = String(this.settings.pricePerKg);
        this.copiesInput.value = String(this.settings.copies);
        this.wallsInput.value = this.settings.walls === undefined ? "" : String(this.settings.walls);
        this.patternSelect.value = this.settings.infillPattern ?? "";
        this.seamSelect.value = this.settings.seam ?? "";
        this.onBedInput.checked = this.settings.supportsOnBedOnly ?? false;
        this.supportsInput.checked = this.settings.supports;
        this.brimInput.checked = this.settings.brim;
        this.ironingInput.checked = this.settings.ironing ?? false;
        this.vaseInput.checked = this.settings.vase ?? false;
        this.treeInput.checked = this.settings.treeSupports ?? false;
        this.fuzzyInput.checked = this.settings.fuzzySkin ?? false;
        this.orientInput.checked = this.settings.autoOrient;
        this.overhangInput.checked = this.settings.showOverhang;
        this.multiColorInput.checked = this.settings.multiColor;
        this.refreshColors();
    }

    private async load() {
        this.showSettings();
        if (!isDesktop()) {
            this.disable("print.desktopOnly");
            return;
        }
        try {
            const status = await Slicer.status();
            if (!status.slicerFound) this.disable("print.noSlicer");
            this.catalog = await Slicer.catalog();
            this.fillPrinters();
        } catch (e) {
            this.showError(String(e));
        }
    }

    private disable(reason: I18nKeys) {
        this.sliceButton.disabled = true;
        this.message.textContent = I18n.translate(reason);
    }

    private fillPrinters() {
        const printers = this.catalog?.printers ?? [];
        this.printerSelect.replaceChildren(
            ...printers.map((p) => option({ value: p.file, textContent: p.name, title: p.name })),
        );
        const chosen =
            printers.find((p) => p.file === this.settings.printer || p.name === this.settings.printer) ??
            printers[0];
        if (chosen) this.printerSelect.value = chosen.file;
        this.settings.printer = this.printerSelect.value;
        this.fillDependentLists();
        this.publishBed();
    }

    private selectedPrinterName() {
        return this.catalog?.printers.find((p) => p.file === this.printerSelect.value)?.name ?? "";
    }

    private fillDependentLists() {
        const printer = this.selectedPrinterName();
        const processes = compatibleWith(this.catalog?.processes ?? [], printer);
        const filaments = compatibleWith(this.catalog?.filaments ?? [], printer);
        this.fillSelect(this.processSelect, processes, this.wantedProcess(processes), /Standard/);
        this.fillSelect(this.filamentSelect, filaments, this.wantedFilament(filaments), /PLA/);
        if (this.settings.material !== undefined || this.settings.layerHeight !== undefined) this.save();
        else void this.showOverrideCount();
    }

    private wantedProcess(processes: CatalogEntry[]) {
        const height = this.settings.layerHeight;
        if (height === undefined) return this.settings.process;
        const index = matchLayerHeight(
            processes.map((p) => p.name),
            height,
        );
        return index >= 0 ? processes[index].file : this.settings.process;
    }

    private wantedFilament(filaments: CatalogEntry[]) {
        const material = this.settings.material;
        if (!material) return this.settings.filament;
        const index = matchMaterial(
            filaments.map((f) => f.name),
            material,
        );
        return index >= 0 ? filaments[index].file : this.settings.filament;
    }

    private fillSelect(
        target: HTMLSelectElement,
        entries: CatalogEntry[],
        wanted: string,
        preferred: RegExp,
    ) {
        target.replaceChildren(
            ...entries.map((e) =>
                option({ value: e.file, textContent: e.name.split(" @")[0], title: e.name }),
            ),
        );
        const chosen =
            entries.find((e) => e.file === wanted) ??
            entries.find((e) => preferred.test(e.name)) ??
            entries[0];
        if (chosen) target.value = chosen.file;
    }

    /** The settings with the lists' choices in them, even before anything was changed. */
    private shownSettings(): PrintSettings {
        return {
            ...this.settings,
            process: this.processSelect.value || this.settings.process,
            filament: this.filamentSelect.value || this.settings.filament,
        };
    }

    private save() {
        const previous = this.settings;
        const infill = Number.parseInt(this.infillInput.value, 10);
        const price = Number.parseFloat(this.priceInput.value);
        const copies = Number.parseInt(this.copiesInput.value, 10);
        this.settings = {
            printer: this.printerSelect.value,
            process: this.processSelect.value,
            filament: this.filamentSelect.value,
            infillPercent: Number.isFinite(infill) ? Math.min(100, Math.max(0, infill)) : 15,
            supports: this.supportsInput.checked,
            brim: this.brimInput.checked,
            ironing: this.ironingInput.checked,
            vase: this.vaseInput.checked,
            treeSupports: this.treeInput.checked,
            fuzzySkin: this.fuzzyInput.checked,
            autoOrient: this.orientInput.checked,
            showOverhang: this.overhangInput.checked,
            multiColor: this.multiColorInput.checked,
            pricePerKg: Number.isFinite(price) && price >= 0 ? price : 20,
            copies: Number.isFinite(copies) ? Math.min(50, Math.max(1, copies)) : 1,
            walls: parseWalls(this.wallsInput.value),
            infillPattern: INFILL_PATTERNS.find((pattern) => pattern === this.patternSelect.value),
            seam: SEAM_POSITIONS.find((seam) => seam === this.seamSelect.value),
            supportsOnBedOnly: this.onBedInput.checked,
            processOverrides: this.settings.processOverrides,
            filamentOverrides: this.settings.filamentOverrides,
            printerOverrides: this.settings.printerOverrides,
        };
        // a panel control touched after the window overrules the window's value for it
        this.settings = dropOverruledOverrides(previous, this.settings);
        void this.showOverrideCount();
        storePrintSettings(this.settings);
        this.publishBed();
    }

    /** The button says how many settings differ from the profile, so a change is never forgotten. */
    private profile(file: string) {
        if (!file) return Promise.resolve(undefined);
        let read = this.profiles.get(file);
        if (read === undefined) {
            read = Slicer.profile(file).catch(() => undefined);
            this.profiles.set(file, read);
        }
        return read;
    }

    /** Shows the tabs for the profiles now chosen, with the panel's own controls and the changes on top. */
    private async showOverrideCount() {
        const settings = this.settings;
        this.presetBar.refresh();
        // the lists hold the choice once they are filled; before that, what was stored
        const [process, filament, printer] = await Promise.all([
            this.profile(this.processSelect.value || settings.process),
            this.profile(this.filamentSelect.value || settings.filament),
            this.profile(this.printerSelect.value || settings.printer),
        ]);
        // another choice was made while the profiles were read: that one draws
        if (settings !== this.settings) return;
        this.settingsView.update({
            process,
            filament,
            printer,
            panel: panelProcessValues(settings),
            processOverrides: settings.processOverrides ?? {},
            filamentOverrides: settings.filamentOverrides ?? {},
            printerOverrides: settings.printerOverrides ?? {},
            onChange: (processOverrides, filamentOverrides, printerOverrides) => {
                this.settings = { ...this.settings, processOverrides, filamentOverrides, printerOverrides };
                storePrintSettings(this.settings);
                this.presetBar.refresh();
            },
        });
    }

    private publishBed() {
        const printer = this.catalog?.printers.find((p) => p.file === this.printerSelect.value);
        const size = bedSize(printer);
        if (size) publishBed(size);
    }

    private async exportStl(): Promise<Uint8Array | undefined> {
        const app = getCurrentApplication();
        const document = app.activeView?.document;
        if (!document) {
            this.showError(I18n.translate("print.noDocument"));
            return undefined;
        }
        const nodes = printableNodes(document);
        if (nodes.length === 0) {
            this.showError(I18n.translate("print.noModel"));
            return undefined;
        }
        const parts = await app.dataExchange.export(".stl binary", nodes);
        if (!parts) {
            this.showError(I18n.translate("print.exportFailed"));
            return undefined;
        }
        return new Uint8Array(await new Blob(parts).arrayBuffer());
    }

    private async slice() {
        this.save();
        this.lastResult = undefined;
        this.previewLayers = undefined;
        showLayerView(undefined);
        storeSliceSummary(undefined);
        this.saveButton.disabled = true;
        this.previewButton.disabled = true;
        this.result.replaceChildren();
        this.warning.replaceChildren();
        this.network.setResult(undefined, "");
        this.showBusy(true);
        try {
            const stl = await this.exportStl();
            if (!stl || !this.checkModel(stl)) return;
            const model = await this.modelToSlice(stl);
            const modelPath = await Slicer.storeModel(model.bytes);
            const tower = this.towerSteps();
            this.lastResult = await Slicer.slice(modelPath, {
                ...this.settings,
                processOverrides: slicerOverrides(this.settings.processOverrides, "process"),
                filamentOverrides: slicerOverrides(this.settings.filamentOverrides, "filament"),
                printerOverrides: slicerOverrides(this.settings.printerOverrides, "printer"),
                filamentSlots: model.slots,
                manualSupports: this.hasEnforcers(),
                pauseHeights: parsePauseHeights(this.pauseInput.value),
                thumbnails: modelThumbnails(getCurrentApplication().activeView),
                ...(this.settings.copies > 1 ? { arrange: true } : {}),
                // a tower must stand as drawn, or its blocks would not sit at their heights
                ...(tower.length > 0 ? { temperatureSteps: tower, autoOrient: false } : {}),
            });
            this.showResult(this.lastResult);
            this.noteOwnSettings();
            storeSliceSummary(this.summaryOf(this.lastResult));
            this.saveButton.disabled = false;
            this.previewButton.disabled = false;
            this.network.setResult(
                this.lastResult,
                getCurrentApplication().activeView?.document.name ?? "kneed",
            );
            this.message.textContent = "";
            await this.showPreview();
        } catch (e) {
            this.showError(String(e));
        } finally {
            this.sliceButton.disabled = false;
        }
    }

    /** Shows the colour → slot list while multi-colour printing is on. */
    private refreshColors() {
        const document = getCurrentApplication().activeView?.document;
        this.colorSlots.hidden = !this.settings.multiColor || !document;
        if (document && this.settings.multiColor) this.colorSlots.show(document, printableNodes(document));
    }

    /** The STL as it is, or a 3MF when parts keep their colours or own settings, or the model prints several times. */
    private async modelToSlice(stl: Uint8Array): Promise<{ bytes: Uint8Array; slots: number }> {
        const copies = this.settings.copies;
        const modifiers = await this.supportParts();
        if (this.settings.multiColor || this.hasOwnSettings()) return this.partsModel(copies, modifiers);
        if (copies <= 1 && modifiers.length === 0) return { bytes: stl, slots: 1 };
        return {
            bytes: await build3mf([{ name: "Kneed", slot: 1, stl }, ...modifiers], this.bedCentre(), copies),
            slots: 1,
        };
    }

    /** Names the parts that printed with their own infill or walls, under the result. */
    private noteOwnSettings() {
        const document = getCurrentApplication().activeView?.document;
        const own = document ? printableNodes(document).filter(hasPartPrintSettings) : [];
        if (own.length === 0) return;
        const names = own.map((n) => n.name).join(", ");
        this.result.append(
            div({ className: style.hint, textContent: I18n.translate("partSettings.used", names) }),
        );
    }

    private hasOwnSettings() {
        const document = getCurrentApplication().activeView?.document;
        return document ? printableNodes(document).some(hasPartPrintSettings) : false;
    }

    private hasEnforcers() {
        const document = getCurrentApplication().activeView?.document;
        return document ? supportModifiers(document).some((m) => m.role === "enforcer") : false;
    }

    /** The support blockers and enforcers, as parts of the same 3MF that Orca does not print. */
    private async supportParts(): Promise<ColorPart[]> {
        const app = getCurrentApplication();
        const document = app.activeView?.document;
        if (!document) return [];
        const parts: ColorPart[] = [];
        for (const { node, role } of supportModifiers(document)) {
            const data = await app.dataExchange.export(".stl binary", [node]);
            if (!data) throw new Error(I18n.translate("print.exportFailed"));
            const stl = new Uint8Array(await new Blob(data).arrayBuffer());
            const subtype = role === "blocker" ? "support_blocker" : "support_enforcer";
            parts.push({ name: node.name, slot: 1, stl, subtype });
        }
        return parts;
    }

    private bedCentre() {
        const bed = bedSize(this.catalog?.printers.find((p) => p.file === this.printerSelect.value));
        return { x: (bed?.width ?? 0) / 2, y: (bed?.depth ?? 0) / 2 };
    }

    /** Every part on its own, in one 3MF that names each part's slot and own settings, centred on the bed. */
    private async partsModel(
        copies: number,
        modifiers: ColorPart[] = [],
    ): Promise<{ bytes: Uint8Array; slots: number }> {
        const app = getCurrentApplication();
        const document = app.activeView?.document;
        if (!document) throw new Error(I18n.translate("print.noDocument"));
        const nodes = printableNodes(document);
        const multiColor = this.settings.multiColor;
        if (multiColor) this.colorSlots.show(document, nodes);
        const parts: ColorPart[] = [];
        for (const node of nodes) {
            const data = await app.dataExchange.export(".stl binary", [node]);
            if (!data) throw new Error(I18n.translate("print.exportFailed"));
            const stl = new Uint8Array(await new Blob(data).arrayBuffer());
            const slot = multiColor ? this.colorSlots.slotOf(nodeColor(document, node)) : 1;
            const settings = orcaPartSettings(partPrintSettings(node));
            parts.push({ name: node.name, slot, stl, settings });
        }
        const slots = Math.max(...parts.map((p) => p.slot));
        return { bytes: await build3mf([...parts, ...modifiers], this.bedCentre(), copies), slots };
    }

    /** A temperature tower's steps, when one is among the parts to print; says so under the warnings. */
    private towerSteps() {
        const document = getCurrentApplication().activeView?.document;
        const steps = document ? towerStepsOf(printableNodes(document)) : [];
        if (steps.length > 0) {
            const range = `${steps[0].temperature} → ${steps[steps.length - 1].temperature} °C`;
            this.warning.append(div({ textContent: I18n.translate("calibration.towerSteps", range) }));
        }
        return steps;
    }

    /** Stops a part too big for the bed; warns, with a one-click fix, about overhangs left without supports. */
    private checkModel(stl: Uint8Array): boolean {
        this.warning.replaceChildren();
        publishThinWalls(undefined);
        const check = checkStl(stl);
        if (!check) return true;
        showOverhang(this.settings.showOverhang ? overhangTriangles(stl) : undefined);
        const printer = this.catalog?.printers.find((p) => p.file === this.printerSelect.value);
        const bed = bedSize(printer);
        if (bed && !fitsBed(check.size, bed, bed.height)) {
            const size = check.size.map((v) => v.toFixed(0)).join(" × ");
            const room = [bed.width, bed.depth, bed.height].filter((v) => v !== undefined).join(" × ");
            this.showError(I18n.translate("print.tooBig", size, room));
            return false;
        }
        if (!this.checkResting()) return false;
        const copies = this.settings.copies;
        const room = bed ? copiesPerBed(check.size, bed) : copies;
        if (copies > room) {
            this.showError(I18n.translate("print.tooManyCopies", copies, room));
            return false;
        }
        // A part the slicer will turn is judged as it will lie, not as it was drawn.
        if (!this.settings.supports && !this.settings.autoOrient && needsSupports(check))
            this.warnOverhang(check.overhangArea);
        this.warnThinWalls(stl);
        return true;
    }

    /**
     * Paints walls too thin to print well purple and says so under any other warning. It does not
     * stop the slice: a thin decoration may be meant, and the slicer prints what it can.
     */
    private warnThinWalls(stl: Uint8Array) {
        const thin = thinWalls(stl);
        publishThinWalls(thin.thinnest === undefined ? undefined : thin.triangles);
        getCurrentApplication().activeView?.update();
        if (thin.thinnest === undefined) return;
        const text = div({
            textContent: I18n.translate("print.thinWalls", thin.thinnest.toFixed(1)),
        });
        this.warning.append(text);
    }

    /**
     * Stops a part that would start in mid-air — drawn above the bed with nothing under it — and
     * offers to drop it down; the slicer only lays the whole model down, not each part.
     */
    private checkResting(): boolean {
        const document = getCurrentApplication().activeView?.document;
        if (!document) return true;
        const nodes = printableNodes(document);
        const boxes = nodes.flatMap((node) => {
            const box = node.boundingBox();
            return box ? [{ node, name: node.name, min: box.min, max: box.max }] : [];
        });
        const floating = floatingParts(boxes);
        if (floating.length === 0) return true;
        const first = floating[0];
        const text = span({
            textContent: I18n.translate("print.floating", first.name, first.gap.toFixed(1)),
        });
        const names = new Set(floating.map((x) => x.name));
        const drop = button({
            className: style.secondary,
            textContent: new Localize("print.dropToBed"),
            onclick: () => {
                const hanging = boxes.filter((x) => names.has(x.name)).map((x) => x.node);
                document.selection.setSelectedNodes(hanging, false);
                PubSub.default.pub("executeCommand", "modify.dropToBed");
                this.warning.replaceChildren();
            },
        });
        this.warning.replaceChildren(text, div({ className: style.buttons }, drop));
        return false;
    }

    private warnOverhang(area: number) {
        const text = span({ textContent: I18n.translate("print.overhang", (area / 100).toFixed(1)) });
        const fixes = div(
            { className: style.buttons },
            this.fixButton("print.enableSupports", this.supportsInput),
            this.fixButton("print.autoOrientShort", this.orientInput),
        );
        this.warning.replaceChildren(text, fixes);
    }

    /** A one-click fix: tick the option and slice again. */
    private fixButton(title: I18nKeys, option: HTMLInputElement) {
        return button({
            className: style.secondary,
            textContent: new Localize(title),
            onclick: () => {
                option.checked = true;
                this.save();
                this.slice();
            },
        });
    }

    private showBusy(busy: boolean) {
        this.sliceButton.disabled = busy;
        this.message.classList.remove(style.error);
        this.message.textContent = busy ? I18n.translate("print.slicing") : "";
    }

    private showError(text: string) {
        this.message.classList.add(style.error);
        this.message.textContent = text;
    }

    private summaryOf(result: SliceResult): SliceSummary {
        const shown = (target: HTMLSelectElement) => target.selectedOptions[0]?.textContent ?? target.value;
        const { printSeconds, filamentGrams, filamentMeters, layers, slotGrams, filamentChanges } = result;
        return {
            printer: shown(this.printerSelect),
            process: shown(this.processSelect),
            filament: shown(this.filamentSelect),
            infillPercent: this.settings.infillPercent,
            supports: this.settings.supports,
            printSeconds,
            filamentGrams,
            filamentMeters,
            layers,
            slotGrams,
            filamentChanges,
            cost:
                filamentGrams === undefined
                    ? undefined
                    : filamentCost(filamentGrams, this.settings.pricePerKg),
            slicedAt: new Date().toISOString(),
        };
    }

    private showResult(result: SliceResult) {
        const t = (key: I18nKeys, ...args: unknown[]) => I18n.translate(key, ...args);
        const rows: [string, string][] = [];
        if (result.printSeconds !== undefined)
            rows.push([t("print.time"), formatDuration(result.printSeconds)]);
        if (result.filamentGrams !== undefined) {
            const meters =
                result.filamentMeters === undefined ? "" : ` · ${result.filamentMeters.toFixed(2)} m`;
            rows.push([t("print.weight"), `${result.filamentGrams.toFixed(1)} g${meters}`]);
            const cost = filamentCost(result.filamentGrams, this.settings.pricePerKg);
            rows.push([t("print.cost"), `€ ${cost.toFixed(2)}`]);
        }
        const slots = result.slotGrams ?? [];
        if (slots.length > 1) {
            slots.forEach((grams, i) => {
                if (grams > 0) rows.push([t("print.slotGrams", i + 1), `${grams.toFixed(1)} g`]);
            });
            rows.push([t("print.colorChanges"), String(result.filamentChanges ?? 0)]);
        }
        if (result.layers !== undefined) rows.push([t("print.layers"), String(result.layers)]);
        this.result.replaceChildren(
            ...rows.map(([label, value]) =>
                div(
                    { className: style.row },
                    span({ textContent: label }),
                    span({ className: style.value, textContent: value }),
                ),
            ),
            this.adviceButton(),
        );
    }

    /**
     * Puts a question for the assistant in the chat: it reads this slice and the settings, and
     * offers better ones to pick with one click. It may change settings; it never prints.
     */
    private adviceButton() {
        return button({
            className: style.secondary,
            textContent: new Localize("print.askAdvice"),
            onclick: () => PubSub.default.pub("askAssistant", I18n.translate("print.advicePrompt")),
        });
    }

    /** Shows the sliced layers in place of the model; parsed once per slice. */
    private async showPreview() {
        if (!this.lastResult) return;
        try {
            this.previewLayers ??= parseGcode(await Slicer.readGcode(this.lastResult.gcodePath));
            showLayerView(new GcodePreview(this.previewLayers, storedBed()));
        } catch (e) {
            this.showError(String(e));
        }
    }

    private async saveGcode() {
        if (!this.lastResult) return;
        const name = getCurrentApplication().activeView?.document.name ?? "kneed";
        try {
            const target = await Slicer.askSavePath(`${name}.gcode`);
            if (!target) return;
            await Slicer.saveGcode(this.lastResult.gcodePath, target);
            PubSub.default.pub("showToast", "print.saved");
        } catch (e) {
            this.showError(String(e));
        }
    }
}

customElements.define("kneed-print-panel", PrintPanel);
