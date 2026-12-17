// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    AsyncController,
    CancelableCommand,
    Combobox,
    command,
    download,
    I18n,
    type IApplication,
    type ICommand,
    type IDocument,
    isReferenceGeometryNode,
    PropertyUtils,
    PubSub,
    property,
    readFilesAsync,
    SelectNodeStep,
    VisualNode,
} from "@chili3d/core";
import { importFiles } from "../utils";

@command({
    key: "file.import",
    icon: "icon-import",
})
export class Import implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const extenstions = application.dataExchange.importFormats().join(",");
        const files = await readFilesAsync(extenstions, true);
        // Closing the file picker is not an error worth a dialog.
        if (!files.isOk) {
            if (files.error !== "cancel") alert(files.error);
            return;
        }
        if (files.value.length > 0) importFiles(application, files.value);
    }
}

/** Every part that shows: what "export everything" means — no sketches, no datum planes. */
export function exportableParts(document: IDocument): VisualNode[] {
    return document.modelManager.findNodes(
        (node) =>
            node instanceof VisualNode &&
            node.visible &&
            node.parentVisible &&
            node.transformMode !== "none" &&
            !isReferenceGeometryNode(node),
    ) as VisualNode[];
}

@command({
    key: "file.export",
    icon: "icon-export",
})
export class Export extends CancelableCommand {
    @property("file.format", {
        combobox: new Combobox<string>(),
    })
    public get format() {
        return this.getPrivateValue("format", ".step");
    }
    public set format(value: string) {
        this.setProperty("format", value);
    }

    @property("option.command.merge")
    public get merge() {
        return this.getPrivateValue("merge", true);
    }
    public set merge(value: boolean) {
        this.setProperty("merge", value);
    }

    constructor() {
        super();
        const property = PropertyUtils.getProperty(Export.prototype, "format")!;
        property.combobox!.items.clear();
        // In the constructor, this.application has not been assigned yet, so use the global app.
        property.combobox!.items.push(...app.dataExchange.exportFormats());
    }

    protected async executeAsync() {
        const nodes = await this.selectNodesAsync();
        if (!nodes || nodes.length === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }

        PubSub.default.pub(
            "showPermanent",
            async () => {
                PubSub.default.pub("showToast", "toast.downloading");
                if (this.merge || nodes.length === 1) {
                    await this.exportMergedAsync(nodes);
                } else {
                    await this.exportAsZipAsync(nodes);
                }
            },
            "toast.excuting{0}",
            I18n.translate("command.file.export"),
        );
    }

    private get suffix() {
        // ".stl binary" and ".ply binary" share the plain file extension.
        if (this.format === ".stl binary") return ".stl";
        if (this.format === ".ply binary") return ".ply";
        return this.format;
    }

    private async exportMergedAsync(nodes: VisualNode[]) {
        const data = await this.application.dataExchange.export(this.format, nodes);
        if (!data) return;
        download(data, `${this.fileStem(nodes)}${this.suffix}`);
    }

    // Browsers block multiple automatic downloads, so pack the files into one zip.
    private async exportAsZipAsync(nodes: VisualNode[]) {
        const { default: JSZip } = await import("jszip");
        const zip = new JSZip();
        const usedNames = new Set<string>();

        for (const node of nodes) {
            const data = await this.application.dataExchange.export(this.format, [node]);
            if (!data) continue;
            zip.file(this.uniqueFileName(node.name, usedNames), new Blob(data));
        }

        download([await zip.generateAsync({ type: "blob" })], `${this.fileStem(nodes)}.zip`);
    }

    /** One part keeps its own name; several are the design, named after the document. */
    private fileStem(nodes: VisualNode[]): string {
        return nodes.length === 1
            ? nodes[0].name
            : (this.application.activeView?.document.name ?? nodes[0].name);
    }

    private uniqueFileName(nodeName: string, usedNames: Set<string>) {
        let fileName = `${nodeName}${this.suffix}`;
        let counter = 1;
        while (usedNames.has(fileName)) {
            fileName = `${nodeName}-${counter++}${this.suffix}`;
        }
        usedNames.add(fileName);
        return fileName;
    }

    private async selectNodesAsync() {
        this.controller = new AsyncController();
        const step = new SelectNodeStep("prompt.select.modelsOrAll", { multiple: true, keepSelection: true });
        const document = this.application.activeView?.document!;
        const data = await step.execute(document, this.controller);
        // ✓ with nothing picked exports the whole design, as Shapr3D's export does
        if (!data?.nodes?.length && this.controller.result?.status === "success") {
            const all = exportableParts(document);
            if (all.length > 0) return all;
        }
        if (!data?.nodes) {
            PubSub.default.pub("showToast", "prompt.select.noModelSelected");
            return undefined;
        }
        return data.nodes;
    }
}
