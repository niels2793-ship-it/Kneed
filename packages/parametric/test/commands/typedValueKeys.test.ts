// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { PubSub } from "@chili3d/core";
import { listenForTypedValue } from "../../src/commands/typedValueKeys";

describe("listenForTypedValue", () => {
    test("a digit opens the box and Enter applies the value, then confirms", async () => {
        const applied: number[] = [];
        let confirmed = 0;
        let handler: ((text: string) => { isOk: boolean }) | undefined;
        let opened = "";
        const original = PubSub.default.pub;
        PubSub.default.pub = ((name: string, text: string, h: any) => {
            if (name === "showInput") {
                opened = text;
                handler = h;
            }
        }) as any;
        const stop = listenForTypedValue(
            (v) => {
                applied.push(v);
                return undefined;
            },
            () => confirmed++,
        );
        try {
            window.dispatchEvent(new KeyboardEvent("keydown", { key: "3" }));
            expect(opened).toBe("3");
            expect(handler!("3,5").isOk).toBe(true);
            await new Promise((r) => setTimeout(r, 5));
            expect(applied).toEqual([3.5]);
            expect(confirmed).toBe(1);
            expect(handler!("abc").isOk).toBe(false);
        } finally {
            stop();
            PubSub.default.pub = original;
        }
    });

    test("letters and removed listeners open nothing", () => {
        let opened = 0;
        const original = PubSub.default.pub;
        PubSub.default.pub = ((name: string) => {
            if (name === "showInput") opened++;
        }) as any;
        const stop = listenForTypedValue(
            () => undefined,
            () => {},
        );
        try {
            window.dispatchEvent(new KeyboardEvent("keydown", { key: "h" }));
            stop();
            window.dispatchEvent(new KeyboardEvent("keydown", { key: "4" }));
            expect(opened).toBe(0);
        } finally {
            PubSub.default.pub = original;
        }
    });

    test("the typed number is previewed as it is typed, and Escape puts the old value back", () => {
        let options: { onEdit?: (t: string) => void; onClose?: () => void } = {};
        const original = PubSub.default.pub;
        PubSub.default.pub = ((name: string, _text: string, _h: any, o: any) => {
            if (name === "showInput") options = o;
        }) as any;
        let value = 2;
        const stop = listenForTypedValue(
            () => undefined,
            () => {},
            {
                save: () => {
                    const before = value;
                    return () => {
                        value = before;
                    };
                },
                preview: (v) => {
                    value = v;
                },
            },
        );
        try {
            window.dispatchEvent(new KeyboardEvent("keydown", { key: "8" }));
            expect(value).toBe(8); // the opening digit already shows
            options.onEdit!("8,5");
            expect(value).toBe(8.5);
            options.onEdit!("8,"); // half-typed: the last whole number stays
            expect(value).toBe(8);
            options.onEdit!("");
            expect(value).toBe(8);
            options.onClose!(); // Escape
            expect(value).toBe(2);
        } finally {
            stop();
            PubSub.default.pub = original;
        }
    });

    test("an Enter keeps the typed value when the box closes", () => {
        let handler: ((text: string) => { isOk: boolean }) | undefined;
        let options: { onClose?: () => void } = {};
        const original = PubSub.default.pub;
        PubSub.default.pub = ((name: string, _text: string, h: any, o: any) => {
            if (name === "showInput") {
                handler = h;
                options = o;
            }
        }) as any;
        let value = 2;
        const stop = listenForTypedValue(
            (v) => {
                value = v;
                return undefined;
            },
            () => {},
            {
                save: () => () => {
                    value = 2;
                },
                preview: (v) => {
                    value = v;
                },
            },
        );
        try {
            window.dispatchEvent(new KeyboardEvent("keydown", { key: "5" }));
            expect(handler!("5").isOk).toBe(true);
            options.onClose!();
            expect(value).toBe(5);
        } finally {
            stop();
            PubSub.default.pub = original;
        }
    });
});
