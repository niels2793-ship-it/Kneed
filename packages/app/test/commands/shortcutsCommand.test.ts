// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Chili3dShortcuts, type I18nKeys } from "@chili3d/core";
import { shortcutRows } from "../../src/commands/shortcutsCommand";

describe("shortcutRows", () => {
    test("lists each named command with its keys as shown on screen, sorted by name", () => {
        const rows = shortcutRows(
            { "edit.undo": "ctrl+z", "edit.redo": ["ctrl+y", "ctrl+shift+z"] },
            (key: I18nKeys) =>
                ({ "command.edit.undo": "Undo", "command.edit.redo": "Redo" })[key as string] ?? key,
        );
        expect(rows).toEqual([
            { keys: "Ctrl+Y / Ctrl+Shift+Z", label: "Redo" },
            { keys: "Ctrl+Z", label: "Undo" },
        ]);
    });

    test("leaves out a command without a name of its own", () => {
        expect(shortcutRows({ "special.last": " " }, (key) => key)).toEqual([]);
    });

    test("the default profile lists the overview itself", () => {
        // the test locale hands keys back as they are, so name just this one
        const rows = shortcutRows(Chili3dShortcuts, (key) =>
            key === "command.help.shortcuts" ? "Help" : "x",
        );
        expect(rows.find((row) => row.label === "Help")?.keys).toBe("F1 / Shift+?");
    });
});
