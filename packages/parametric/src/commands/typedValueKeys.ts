// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type I18nKeys, PubSub, Result } from "@chili3d/core";

const STARTERS = ["-", ".", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

function typingIntoField(): boolean {
    const active = document.activeElement as HTMLElement | null;
    if (active === null) return false;
    return active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable;
}

/**
 * Shapr3D-style typing during a face pick: a digit opens the floating box, and Enter there
 * hands the number to `apply` and then `confirm` — so "pick faces, type 3, Enter" finishes the
 * command the way a drag-driven one does. Returns the listener's removal.
 */
export function listenForTypedValue(
    apply: (value: number) => I18nKeys | undefined,
    confirm: () => void,
): () => void {
    const onKey = (event: KeyboardEvent) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (!STARTERS.includes(event.key) || typingIntoField()) return;
        event.preventDefault();
        event.stopPropagation();
        PubSub.default.pub("showInput", event.key, (text: string) => {
            const value = Number(text.replace(",", "."));
            if (!Number.isFinite(value)) return Result.err("error.input.invalidNumber");
            const error = apply(value);
            if (error) return Result.err(error);
            setTimeout(confirm, 0);
            return Result.ok(text);
        });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
}
