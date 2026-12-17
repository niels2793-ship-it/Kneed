// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Chili3dShortcuts, type I18nKeys } from "@chili3d/core";
import {
    balanceColumns,
    groupShortcutRows,
    keyCaps,
    shortcutGroup,
    shortcutRows,
} from "../../src/commands/shortcutsCommand";

describe("shortcutRows", () => {
    test("lists each named command with its keys as shown on screen, sorted by name", () => {
        const rows = shortcutRows(
            { "edit.undo": "ctrl+z", "edit.redo": ["ctrl+y", "ctrl+shift+z"] },
            (key: I18nKeys) =>
                ({ "command.edit.undo": "Undo", "command.edit.redo": "Redo" })[key as string] ?? key,
        );
        expect(rows).toEqual([
            { keys: "Ctrl+Y / Ctrl+Shift+Z", label: "Redo", command: "edit.redo" },
            { keys: "Ctrl+Z", label: "Undo", command: "edit.undo" },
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
        expect(rows.find((row) => row.label === "Help")?.keys).toBe("F1 / ?");
    });

    test("two commands with one name share a row, the plain key first", () => {
        const rows = shortcutRows({ "modify.fillet": "shift+f", "feature.fillet": "f" }, () => "Fillet");
        expect(rows).toEqual([{ keys: "F / Shift+F", label: "Fillet", command: "modify.fillet" }]);
    });
});

describe("shortcutGroup", () => {
    test.each([
        ["create.rect", "sketch"],
        ["sketch.create", "sketch"],
        ["feature.extrude", "shape"],
        ["boolean.common", "shape"],
        ["modify.moveArrows", "move"],
        ["view.fit", "view"],
        ["edit.isolate", "view"],
        ["edit.undo", "general"],
        ["modify.deleteNode", "general"],
        ["doc.save", "general"],
    ])("%s goes under %s", (command, group) => {
        expect(shortcutGroup(command)).toBe(group);
    });
});

describe("groupShortcutRows", () => {
    test("keeps the section order and leaves empty sections out", () => {
        const rows = [
            { keys: "Ctrl+Z", label: "Undo", command: "edit.undo" },
            { keys: "R", label: "Rect", command: "create.rect" },
        ];
        expect(groupShortcutRows(rows).map(([group, list]) => [group, list.map((r) => r.label)])).toEqual([
            ["sketch", ["Rect"]],
            ["general", ["Undo"]],
        ]);
    });
});

describe("balanceColumns", () => {
    test("puts each section in the shortest column so far, keeping their order", () => {
        expect(balanceColumns([9, 14, 7, 8, 14, 7], ["a", "b", "c", "d", "e", "f"], 3)).toEqual([
            ["a", "e"],
            ["b", "f"],
            ["c", "d"],
        ]);
    });

    test("leaves no empty column when there are fewer sections", () => {
        expect(balanceColumns([3], ["a"], 3)).toEqual([["a"]]);
    });
});

describe("keyCaps", () => {
    test("puts each alternative on a cap of its own", () => {
        const caps = keyCaps("/ / Ctrl+F");
        expect([...caps.querySelectorAll("kbd")].map((x) => x.textContent)).toEqual(["/", "Ctrl+F"]);
    });

    test("a single key is one cap", () => {
        expect(keyCaps("Shift+C").querySelectorAll("kbd")).toHaveLength(1);
    });
});
