// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { I18n, type IHistoryRecord, PubSub } from "@chili3d/core";
import { afterEach, describe, expect, test } from "@rstest/core";
import { announceHistoryStep, historyLabel } from "../src/commands/historyLabel";

describe("historyLabel", () => {
    test.each([
        ["excute edit.paste", I18n.translate("command.edit.paste")],
        ["execute edit.paste", I18n.translate("command.edit.paste")],
        ["edit.paste", I18n.translate("command.edit.paste")],
        // a fillet's transaction is named by its feature type alone
        ["excute fillet", I18n.translate("command.feature.fillet")],
        ["excute chamfer", I18n.translate("command.feature.chamfer")],
        // plain-named records: the assistant's edits and hand edits in the panels
        ["AI transform node", I18n.translate("command.ai.toggleChat")],
        ["AI variables: set", I18n.translate("command.ai.toggleChat")],
        ["change color", I18n.translate("common.color")],
        ["create sketch", I18n.translate("command.sketch.create")],
    ])("names the command of %s", (name, label) => {
        expect(historyLabel(name)).toBe(label);
    });

    test.each([["reselect edges"], ["excute no.such.command"], [undefined]])(
        "is undefined for %s",
        (name) => {
            expect(historyLabel(name)).toBeUndefined();
        },
    );
});

describe("announceHistoryStep", () => {
    const record = (name: string) => ({ name }) as IHistoryRecord;
    const pub = PubSub.default.pub;
    afterEach(() => {
        PubSub.default.pub = pub;
    });

    function capture() {
        const calls: unknown[][] = [];
        PubSub.default.pub = ((...args: unknown[]) => {
            calls.push(args);
        }) as typeof PubSub.default.pub;
        return calls;
    }

    test("names the tool when the record has one", () => {
        const calls = capture();
        announceHistoryStep("undone", record("excute edit.paste"));
        announceHistoryStep("redone", record("excute edit.paste"));
        expect(calls).toEqual([
            ["showToast", "toast.undone{0}", I18n.translate("command.edit.paste")],
            ["showToast", "toast.redone{0}", I18n.translate("command.edit.paste")],
        ]);
    });

    test("stays generic for an internal edit", () => {
        const calls = capture();
        announceHistoryStep("undone", record("reselect edges"));
        expect(calls).toEqual([["showToast", "toast.undone"]]);
    });

    test("says nothing when there was nothing to take back", () => {
        const calls = capture();
        announceHistoryStep("redone", undefined);
        expect(calls).toEqual([]);
    });
});
