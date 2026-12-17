// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// Support blockers and enforcers, as OrcaSlicer and Creality Print have them: a body that is not
// printed but tells the slicer where no support may go, or where it must. A body takes the role
// by wearing a reserved material — the document format stays as it is, the role is visible (see-
// through red or green) and undoable like any colour, and the material is recognised by its name
// in any of the app's languages, so switching language keeps the role.

import type { IDocument } from "../document";
import { Transaction } from "../foundation";
import { I18n, type I18nKeys } from "../i18n";
import { Material } from "../material";
import type { INode } from "../model";

export type SupportRole = "blocker" | "enforcer";

export const SUPPORT_ROLES: Readonly<Record<SupportRole, { key: I18nKeys; color: number }>> = {
    blocker: { key: "print.supportBlocker", color: 0xff3b30 },
    enforcer: { key: "print.supportEnforcer", color: 0x2ecc71 },
};

const ROLE_OPACITY = 0.4;

/** The role a material name stands for, in whichever language it was named. */
export function roleOfMaterialName(name: string): SupportRole | undefined {
    for (const role of Object.keys(SUPPORT_ROLES) as SupportRole[]) {
        const key = SUPPORT_ROLES[role].key;
        const names = [
            I18n.translate(key),
            ...I18n.getLanguages().map((l) => I18n.translateLanguage(l, key)),
        ];
        if (names.includes(name)) return role;
    }
    return undefined;
}

function materialIdOf(node: INode): string | undefined {
    const id = (node as { materialId?: string | string[] }).materialId;
    return Array.isArray(id) ? id[0] : id;
}

/** The role the node's material gives it, if any. */
export function supportRoleOf(document: IDocument, node: INode): SupportRole | undefined {
    const id = materialIdOf(node);
    if (id === undefined) return undefined;
    const material = document.modelManager.materials.find((m) => m.id === id);
    return material ? roleOfMaterialName(material.name) : undefined;
}

function roleMaterial(document: IDocument, role: SupportRole): Material {
    const materials = document.modelManager.materials;
    const existing = materials.find((m) => roleOfMaterialName(m.name) === role);
    if (existing) return existing;
    const { key, color } = SUPPORT_ROLES[role];
    const material = new Material({ document, name: I18n.translate(key), color });
    material.opacity = ROLE_OPACITY;
    materials.push(material);
    return material;
}

/**
 * Gives the parts the role, as one undoable step; parts that all have it already go back to the
 * document's first ordinary material, so the same command switches the role off. True when the
 * parts have the role afterwards.
 */
export function toggleSupportRole(document: IDocument, nodes: INode[], role: SupportRole): boolean {
    const parts = nodes.filter((node) => "materialId" in node);
    if (parts.length === 0) return false;
    const off = parts.every((part) => supportRoleOf(document, part) === role);
    Transaction.execute(document, "support role", () => {
        const plain = document.modelManager.materials.find((m) => roleOfMaterialName(m.name) === undefined);
        const material = off ? plain : roleMaterial(document, role);
        if (!material) return;
        for (const part of parts) (part as { materialId: string | string[] }).materialId = material.id;
    });
    document.visual.update();
    return !off;
}
