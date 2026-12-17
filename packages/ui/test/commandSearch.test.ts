// Part of the Kneed project, under the AGPL-3.0 License.

import { ObservableCollection } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import {
    type CommandEntry,
    fold,
    rankCommands,
    recentCommands,
    rememberCommand,
    ribbonCommands,
} from "../src/commandSearch/commandSearch";

describe("ribbonCommands", () => {
    test("collects every command of the visible tabs once, from stacks, pulldowns and push buttons", () => {
        const tab = (visible: boolean, items: unknown[]) => ({ visible, groups: [{ items }] });
        const ribbon = {
            tabs: [
                tab(true, [
                    "create.box",
                    new ObservableCollection("create.line", "create.box"),
                    { type: "pulldown", items: ["create.circle", { type: "push", command: "create.rect" }] },
                    { type: "push", command: "modify.fillet" },
                ]),
                tab(false, ["sketch.only"]),
            ],
        } as never;
        expect(ribbonCommands(ribbon)).toEqual([
            "create.box",
            "create.line",
            "create.circle",
            "create.rect",
            "modify.fillet",
        ]);
    });
});

describe("rankCommands", () => {
    const entries: CommandEntry[] = [
        { key: "modify.chamfer", label: "Afschuinen" },
        { key: "modify.fillet", label: "Afronden" },
        { key: "print.elephantFoot", label: "Olifantsvoet" },
        { key: "feature.primitiveBox", label: "Blok" },
        { key: "modify.split", label: "Opdelen voor bed" },
    ];

    test("puts a name that starts with the query first, then a word that does, then anywhere", () => {
        expect(rankCommands(entries, "af").map((x) => x.label)).toEqual(["Afronden", "Afschuinen"]);
        expect(rankCommands(entries, "bed").map((x) => x.label)).toEqual(["Opdelen voor bed"]);
        expect(rankCommands(entries, "voet").map((x) => x.label)).toEqual(["Olifantsvoet"]);
    });

    test("finds by the command's key too, and lists all for an empty query", () => {
        expect(rankCommands(entries, "fillet").map((x) => x.label)).toEqual(["Afronden"]);
        expect(rankCommands(entries, "  ")).toHaveLength(5);
        expect(rankCommands(entries, "", 2)).toHaveLength(2);
        expect(rankCommands(entries, "xyz")).toEqual([]);
    });

    test("leads an empty search with the recent commands, newest first", () => {
        const ranked = rankCommands(entries, "", 3, ["modify.split", "feature.primitiveBox"]);
        expect(ranked.map((x) => x.label)).toEqual(["Opdelen voor bed", "Blok", "Afronden"]);
    });

    test("ignores case and accents", () => {
        expect(fold("Creëer")).toBe("creeer");
    });
});

describe("recent commands", () => {
    test("keeps the newest five, each once, and skips repeat-last and the search", () => {
        localStorage.removeItem("kneed.recentCommands");
        for (const key of ["a", "b", "c", "a", "special.last", "view.commandSearch", "d", "e", "f"]) {
            rememberCommand(key);
        }
        expect(recentCommands()).toEqual(["f", "e", "d", "a", "c"]);
        localStorage.removeItem("kneed.recentCommands");
    });
});
