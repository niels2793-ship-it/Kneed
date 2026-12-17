// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { I18n } from "../src/i18n";
import { Material } from "../src/material";
import type { INode } from "../src/model";
import { roleOfMaterialName, supportRoleOf, toggleSupportRole } from "../src/print/supportRole";
import { createMockDocument } from "../test-utils";

describe("support roles", () => {
    test("recognises a role in any registered language", () => {
        I18n.addLanguage({
            display: "Nederlands",
            language: "nl-test",
            translation: {
                "print.supportBlocker": "Supportblokker",
                "print.supportEnforcer": "Supportdwinger",
            } as never,
        });
        try {
            expect(roleOfMaterialName("Supportblokker")).toBe("blocker");
            expect(roleOfMaterialName("Supportdwinger")).toBe("enforcer");
            // the current language (keys echo in tests) counts too
            expect(roleOfMaterialName("print.supportBlocker")).toBe("blocker");
            expect(roleOfMaterialName("Filament Rood")).toBeUndefined();
        } finally {
            I18n.removeLanguage("nl-test");
        }
    });

    test("toggles a part into a see-through blocker and back to its plain material", () => {
        const document = createMockDocument();
        const plain = new Material({ document, name: "Default", color: 0xdddddd });
        document.modelManager.materials.push(plain);
        const part = { materialId: plain.id } as unknown as INode;

        expect(toggleSupportRole(document, [part], "blocker")).toBe(true);
        expect(supportRoleOf(document, part)).toBe("blocker");
        const blocker = document.modelManager.materials.find((m) => m.id !== plain.id)!;
        expect(blocker.opacity).toBeCloseTo(0.4);

        expect(toggleSupportRole(document, [part], "blocker")).toBe(false);
        expect((part as unknown as { materialId: string }).materialId).toBe(plain.id);
    });

    test("an enforcer reuses the document's enforcer material", () => {
        const document = createMockDocument();
        const a = { materialId: "x" } as unknown as INode;
        const b = { materialId: "x" } as unknown as INode;
        toggleSupportRole(document, [a], "enforcer");
        toggleSupportRole(document, [b], "enforcer");
        expect(document.modelManager.materials.length).toBe(1);
        expect(supportRoleOf(document, b)).toBe("enforcer");
    });
});
