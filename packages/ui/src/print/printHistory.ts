// Part of the Kneed project, under the AGPL-3.0 License.
//
// What was printed from Kneed: when, how long, how many grams from which slot, and with which
// settings, so a print that came out well can be made again with the same settings.

import { changePrintSettings, type PrintSettings } from "@chili3d/core";

export const HISTORY_KEY = "kneed.printHistory";
/** The history keeps this many prints, the newest first. */
export const HISTORY_LIMIT = 100;

export type PrintOutcome = "sent" | "done" | "stopped";

export interface PrintRecord {
    id: string;
    /** ISO time it was sent. */
    at: string;
    name: string;
    seconds?: number;
    grams?: number;
    /** Grams per slot ("box-slot"), with what the slot held. */
    slots: { key: string; grams: number; kind?: string; color?: string }[];
    settings: PrintSettings;
    outcome: PrintOutcome;
    /** How far it got, for a stopped print. */
    percent?: number;
}

export function loadHistory(): PrintRecord[] {
    try {
        const list = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
        return Array.isArray(list) ? list.filter((r) => typeof r?.id === "string" && r.settings) : [];
    } catch {
        return [];
    }
}

function store(list: PrintRecord[]) {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_LIMIT)));
    window.dispatchEvent(new CustomEvent(HISTORY_KEY));
}

/** Adds a print that was just sent; its id comes back for marking how it ended. */
export function recordPrint(record: Omit<PrintRecord, "id" | "at" | "outcome">, now = new Date()): string {
    const id = `p${now.getTime().toString(36)}`;
    store([{ ...record, id, at: now.toISOString(), outcome: "sent" }, ...loadHistory()]);
    return id;
}

export function markPrint(id: string, outcome: PrintOutcome, percent?: number) {
    store(loadHistory().map((r) => (r.id === id ? { ...r, outcome, percent } : r)));
}

export function forgetPrint(id: string) {
    store(loadHistory().filter((r) => r.id !== id));
}

/** Puts a past print's settings back in the Printen panel (an open panel follows). */
export function reuseSettings(record: PrintRecord) {
    changePrintSettings(record.settings);
}
