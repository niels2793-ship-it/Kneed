// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    describeSize,
    EditableShapeNode,
    GetOrSelectNodeStep,
    I18n,
    type IApplication,
    type ICommand,
    type IDocument,
    type IShape,
    type IStep,
    type LibraryPart,
    libraryPart,
    listLibraryParts,
    MultistepCommand,
    PubSub,
    removeLibraryPart,
    ShapeNode,
    saveLibraryPart,
    Transaction,
} from "@chili3d/core";
import { button, div, input, label, span } from "@chili3d/element";

/** The chosen parts as one shape in world space: one part as is, several combined. */
function oneShape(nodes: readonly ShapeNode[]): IShape | undefined {
    const shapes = nodes.map((node) => node.shape.value.transformedMul(node.worldTransform()));
    if (shapes.length === 1) return shapes[0];
    const combined = shapeFactory.combine(shapes);
    return combined.isOk ? combined.value : undefined;
}

/**
 * Save to library: the chosen parts go, under a name, into the user's own library, kept on this
 * computer for every project. Several parts are kept together as one.
 */
@command({ key: "library.save", icon: "icon-librarySave" })
export class SaveToLibraryCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectNodeStep("prompt.select.models", { multiple: true })];
    }

    protected override executeMainTask() {
        const nodes = (this.stepDatas[0].nodes ?? []).filter(
            (node): node is ShapeNode => node instanceof ShapeNode && node.shape.isOk,
        );
        const shape = oneShape(nodes);
        if (!shape) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const name = input({
            value: nodes[0].name,
            style: { width: "220px" },
            onkeydown: (e) => e.stopPropagation(),
        });
        const content = div(
            { style: { display: "flex", alignItems: "center", gap: "10px" } },
            label({ textContent: I18n.translate("library.name") }),
            name,
        );
        const storage = this.application.storage;
        PubSub.default.pub("showDialog", "command.library.save", content, async () => {
            const part = libraryPart(shapeConverter, name.value, shape);
            if (!part.isOk) {
                PubSub.default.pub("showToast", "error.default:{0}", part.error);
                return;
            }
            const saved = await saveLibraryPart(storage, part.value);
            PubSub.default.pub(
                "showToast",
                saved ? "library.saved:{0}" : "library.saveFailed",
                part.value.name,
            );
        });
    }
}

/** Puts a library part into the document, standing on the bed's middle; returns the new node. */
export function insertLibraryPart(document: IDocument, part: LibraryPart): EditableShapeNode | undefined {
    const shape = shapeConverter.convertFromBrep(part.brep);
    if (!shape.isOk) {
        PubSub.default.pub("showToast", "error.default:{0}", shape.error);
        return undefined;
    }
    let node: EditableShapeNode | undefined;
    Transaction.execute(document, "excute library.open", () => {
        node = new EditableShapeNode({ document, name: part.name, shape: shape.value });
        document.modelManager.addNode(node);
        document.visual.update();
    });
    return node;
}

/** Library: the user's own parts, newest first, to put into the design or throw away. */
@command({ key: "library.open", icon: "icon-library", isApplicationCommand: true })
export class OpenLibraryCommand implements ICommand {
    async execute(app: IApplication): Promise<void> {
        const parts = await listLibraryParts(app.storage);
        let chosen = parts[0];
        const rows = div({
            style: {
                display: "flex",
                flexDirection: "column",
                gap: "4px",
                maxHeight: "50vh",
                overflow: "auto",
                minWidth: "340px",
            },
        });
        const content = div({}, rows);
        const insert = async () => {
            if (!chosen) return;
            const document = app.activeView?.document ?? (await app.newDocument(chosen.name));
            insertLibraryPart(document, chosen);
        };
        const paint = () => {
            rows.replaceChildren(
                ...(parts.length === 0
                    ? [span({ textContent: I18n.translate("library.empty"), style: { opacity: "0.7" } })]
                    : parts.map((part) =>
                          this.row(part, part === chosen, {
                              choose: () => {
                                  chosen = part;
                                  paint();
                              },
                              insert: () => {
                                  chosen = part;
                                  void insert();
                                  rows.closest("dialog")?.remove();
                              },
                              remove: async () => {
                                  await removeLibraryPart(app.storage, part.id);
                                  parts.splice(parts.indexOf(part), 1);
                                  if (chosen === part) chosen = parts[0];
                                  paint();
                              },
                          }),
                      )),
            );
        };
        paint();
        PubSub.default.pub("showDialog", "command.library.open", content, [
            { content: "library.insert", onclick: () => void insert() },
            { content: "common.cancel" },
        ]);
    }

    private row(part: LibraryPart, chosen: boolean, act: { choose(): void; insert(): void; remove(): void }) {
        return div(
            {
                style: {
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "6px 8px",
                    borderRadius: "6px",
                    cursor: "pointer",
                    background: chosen ? "var(--hover-background-color, rgba(0,120,255,0.12))" : "",
                },
                onclick: act.choose,
                ondblclick: act.insert,
            },
            div(
                { style: { display: "flex", flexDirection: "column", flex: "1" } },
                span({ textContent: part.name, style: { fontWeight: "500" } }),
                span({
                    textContent: `${describeSize(part.size)} · ${new Date(part.savedAt).toLocaleDateString()}`,
                    style: { opacity: "0.65", fontSize: "12px" },
                }),
            ),
            button({
                textContent: "×",
                title: I18n.translate("library.remove"),
                onclick: (e: MouseEvent) => {
                    e.stopPropagation();
                    act.remove();
                },
            }),
        );
    }
}
