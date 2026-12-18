// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { PubSub, setCurrentApplication } from "@chili3d/core";
import { createMockApplication } from "@chili3d/core/test-utils";
import { PrintPanel } from "../src/print/printPanel";

describe("print advice", () => {
    test("after a slice, one button puts the advice question in the assistant's chat", () => {
        setCurrentApplication(createMockApplication());
        const panel = new PrintPanel();
        const asked: string[] = [];
        const listener = (text: string) => asked.push(text);
        PubSub.default.sub("askAssistant", listener);
        try {
            (panel as any).showResult({ printSeconds: 600, layers: 10, gcodePath: "x" });
            const buttons = [...panel.querySelectorAll("button")];
            const advice = buttons.find((b) => b.textContent === "print.askAdvice");
            expect(advice).toBeDefined();
            advice!.click();
            expect(asked).toEqual(["print.advicePrompt"]);
        } finally {
            PubSub.default.remove("askAssistant", listener);
        }
    });
});
