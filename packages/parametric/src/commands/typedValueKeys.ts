// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type I18nKeys, PubSub, Result } from "@chili3d/core";

const STARTERS = ["-", ".", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Follows the number while it is typed: `save` notes the value before the box opens and
 * returns how to put it back, `preview` shows a typed number without committing it. Escape
 * (any close but Enter) restores what was saved.
 */
export interface TypedValuePreview {
    save(): () => void;
    preview(value: number): void;
}

/**
 * The usual `TypedValuePreview`: one property, read and written as a command's own. `accept`
 * turns a typed number into the property's value, or refuses it (undefined) — a refused
 * number leaves the preview on the last one taken.
 */
export function previewInto<T>(
    read: () => T,
    write: (value: T) => void,
    accept: (typed: number) => T | undefined,
): TypedValuePreview {
    return {
        save: () => {
            const before = read();
            return () => write(before);
        },
        preview: (typed) => {
            const value = accept(typed);
            if (value !== undefined) write(value);
        },
    };
}

function parseTyped(text: string): number | undefined {
    const value = Number(text.replace(",", "."));
    return text.trim() !== "" && Number.isFinite(value) ? value : undefined;
}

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
    live?: TypedValuePreview,
): () => void {
    const onKey = (event: KeyboardEvent) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (!STARTERS.includes(event.key) || typingIntoField()) return;
        event.preventDefault();
        event.stopPropagation();
        const restore = live?.save();
        let entered = false;
        const preview = (text: string) => {
            const value = parseTyped(text);
            if (value !== undefined) live?.preview(value);
        };
        PubSub.default.pub(
            "showInput",
            event.key,
            (text: string) => {
                const value = parseTyped(text);
                if (value === undefined) return Result.err("error.input.invalidNumber");
                const error = apply(value);
                if (error) return Result.err(error);
                entered = true;
                setTimeout(confirm, 0);
                return Result.ok(text);
            },
            {
                onEdit: preview,
                onClose: () => {
                    if (!entered) restore?.();
                },
            },
        );
        preview(event.key);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
}
