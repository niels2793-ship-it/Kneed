// Part of the Kneed project, under the AGPL-3.0 License.

import { describe, expect, test } from "@rstest/core";
import type { Mesh, MeshBasicMaterial } from "three";
import { BED_LOOK, PrintBed } from "../src/printBed";

const plateOf = (bed: PrintBed) => (bed.children[0] as Mesh).material as MeshBasicMaterial;

describe("PrintBed theme", () => {
    test("draws the light plate, and the dark one once the theme turns dark", async () => {
        document.documentElement.setAttribute("theme", "light");
        const bed = new PrintBed();
        try {
            expect(plateOf(bed).opacity).toBe(BED_LOOK.light.plateOpacity);
            document.documentElement.setAttribute("theme", "dark");
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(plateOf(bed).opacity).toBe(BED_LOOK.dark.plateOpacity);
            expect(plateOf(bed).color.getHex()).toBe(BED_LOOK.dark.plate);
        } finally {
            bed.dispose();
            document.documentElement.removeAttribute("theme");
        }
    });
});
