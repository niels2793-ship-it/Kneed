// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { INode } from "@chili3d/core";
import { TestDocument } from "@chili3d/core/test-utils";
import { applyFilamentColor } from "../src/selectionBar/filamentColors";

const part = () => ({ materialId: "default" }) as unknown as INode & { materialId: string };

describe("applyFilamentColor", () => {
    test("makes one material per colour and gives it to every part", () => {
        const document = new TestDocument();
        const [a, b] = [part(), part()];

        applyFilamentColor(document, [a, b], "Red", 0xe53935);
        applyFilamentColor(document, [part()], "Red", 0xe53935);

        const reds = document.modelManager.materials.filter((m) => m.color === 0xe53935);
        expect(reds).toHaveLength(1);
        expect(reds[0].name).toBe("Filament Red");
        expect(a.materialId).toBe(reds[0].id);
        expect(b.materialId).toBe(reds[0].id);
    });
});
