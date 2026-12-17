// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    BoundingBox,
    cloneForCopyNode,
    command,
    type IApplication,
    type ICommand,
    type IDocument,
    type INode,
    isConsumedTool,
    isReferenceGeometryNode,
    Matrix4,
    PubSub,
    Transaction,
    VisualNode,
} from "@chili3d/core";
import { duplicateOffset } from "./modify/duplicate";

/** A part the user can pick, copy or select all of: visible, not a sketch, plane or used-up tool. */
export function isPickablePart(node: INode): node is VisualNode {
    return (
        node instanceof VisualNode &&
        node.visible &&
        node.parentVisible &&
        node.transformMode !== "none" &&
        !isReferenceGeometryNode(node) &&
        !isConsumedTool(node)
    );
}

/** Ctrl+A: every visible part of the active document. */
@command({ key: "edit.selectAll", icon: "icon-check" })
export class SelectAllCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const document = application.activeView?.document;
        if (document === undefined) return;
        const parts = document.modelManager.findNodes(isPickablePart);
        document.selection.setSelectedNodes(parts, false);
        document.visual.update();
    }
}

/** What Ctrl+C took: the parts and the document they live in. */
const clipboard: { document?: IDocument; nodes: VisualNode[]; pastes: number } = { nodes: [], pastes: 0 };

/** Ctrl+C: remembers the selected parts for Ctrl+V. */
@command({ key: "edit.copy", icon: "icon-copy" })
export class CopyCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const document = application.activeView?.document;
        const nodes = document?.selection.getSelectedNodes().filter(isPickablePart) ?? [];
        if (document === undefined || nodes.length === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        clipboard.document = document;
        clipboard.nodes = nodes;
        clipboard.pastes = 0;
        PubSub.default.pub("showToast", "toast.copied");
    }
}

/** Ctrl+V: places a copy of what Ctrl+C took beside the originals, one step further each time. */
@command({ key: "edit.paste", icon: "icon-paste" })
export class PasteCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const document = application.activeView?.document;
        const nodes = clipboard.nodes.filter((node) => node.parent !== undefined);
        if (document === undefined || nodes.length === 0) return;
        if (document !== clipboard.document) {
            PubSub.default.pub("showToast", "toast.paste.otherDocument");
            return;
        }
        clipboard.pastes++;
        const box = nodes.reduce<BoundingBox | undefined>(
            (all, node) => BoundingBox.combine(all, node.boundingBox()),
            undefined,
        );
        const shift = Matrix4.fromTranslation(duplicateOffset(box) * clipboard.pastes, 0, 0);
        Transaction.execute(document, "excute edit.paste", () => {
            const copies = nodes.map((node) => cloneForCopyNode(node, shift));
            document.modelManager.addNode(...copies);
            document.selection.setSelectedNodes(copies, false);
            document.visual.update();
        });
    }
}

/** Shift+H: hides the selected parts (Shapr3D's Hide); Alt+H brings everything back. */
@command({ key: "edit.hideSelected", icon: "icon-eye-slash" })
export class HideSelectedCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const document = application.activeView?.document;
        const nodes = document?.selection.getSelectedNodes().filter(isPickablePart) ?? [];
        if (document === undefined || nodes.length === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        Transaction.execute(document, "excute edit.hideSelected", () => {
            for (const node of nodes) node.visible = false;
        });
        document.selection.clearSelection();
        document.visual.update();
    }
}

/** Alt+H: shows every part that was hidden by hand. Sketches and planes keep their own state. */
@command({ key: "edit.showAll", icon: "icon-eye" })
export class ShowAllCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const document = application.activeView?.document;
        if (document === undefined) return;
        const hidden = document.modelManager.findNodes(
            (node) =>
                node instanceof VisualNode &&
                !node.visible &&
                node.transformMode !== "none" &&
                !isReferenceGeometryNode(node) &&
                !isConsumedTool(node),
        );
        if (hidden.length === 0) return;
        Transaction.execute(document, "excute edit.showAll", () => {
            for (const node of hidden) node.visible = true;
        });
        document.visual.update();
    }
}

/** I: shows only the selected parts (Shapr3D's Isolate); Alt+H brings the rest back. */
@command({ key: "edit.isolate", icon: "icon-eye" })
export class IsolateCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const document = application.activeView?.document;
        const keep = new Set<INode>(document?.selection.getSelectedNodes().filter(isPickablePart) ?? []);
        if (document === undefined || keep.size === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const others = document.modelManager
            .findNodes(isPickablePart)
            .filter((node) => !keep.has(node) && !containsAny(node, keep));
        Transaction.execute(document, "excute edit.isolate", () => {
            for (const node of others) node.visible = false;
        });
        document.visual.update();
    }
}

/** Whether `node` holds one of `parts` (a folder around a kept part must stay visible). */
function containsAny(node: INode, parts: ReadonlySet<INode>): boolean {
    for (const part of parts) {
        for (let parent = part.parent; parent !== undefined; parent = parent.parent) {
            if (parent === node) return true;
        }
    }
    return false;
}

/** F2: renames the picked part right in the parts list, as the file explorer does. */
@command({ key: "edit.rename", icon: "icon-tag" })
export class RenameCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const nodes = application.activeView?.document.selection.getSelectedNodes() ?? [];
        if (nodes.length === 1) PubSub.default.pub("renameNode", nodes[0]);
    }
}
