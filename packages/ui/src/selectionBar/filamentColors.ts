// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type I18nKeys, type IDocument, type INode, Material, Transaction } from "@chili3d/core";

/** Common filament colours, for giving a part its colour in one click (CFS slots follow colour). */
export const FILAMENT_COLORS: readonly { name: I18nKeys; color: number }[] = [
    { name: "filament.white", color: 0xf5f5f5 },
    { name: "filament.black", color: 0x262626 },
    { name: "filament.grey", color: 0x9e9e9e },
    { name: "filament.red", color: 0xe53935 },
    { name: "filament.orange", color: 0xfb8c00 },
    { name: "filament.yellow", color: 0xfdd835 },
    { name: "filament.green", color: 0x43a047 },
    { name: "filament.blue", color: 0x1e88e5 },
];

const sameColor = (a: number | string, b: number) =>
    typeof a === "number" ? a === b : Number.parseInt(a.replace("#", ""), 16) === b;

/** The document's material of this colour, made (and named after the filament) when it has none. */
function materialOf(document: IDocument, name: string, color: number): Material {
    const materials = document.modelManager.materials;
    const existing = materials.find((m) => sameColor(m.color, color));
    if (existing) return existing;
    const material = new Material({ document, name: `Filament ${name}`, color });
    materials.push(material);
    return material;
}

/** Gives the parts this colour, as one undoable step. */
export function applyFilamentColor(document: IDocument, nodes: INode[], name: string, color: number) {
    const parts = nodes.filter((node) => "materialId" in node);
    if (parts.length === 0) return;
    Transaction.execute(document, "colour parts", () => {
        const material = materialOf(document, name, color);
        for (const part of parts) (part as { materialId: string | string[] }).materialId = material.id;
    });
    document.visual.update();
}
