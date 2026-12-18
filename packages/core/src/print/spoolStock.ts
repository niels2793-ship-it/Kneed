// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/**
 * How much filament is left on each spool. The printer only knows that for Creality's own RFID
 * spools, so Kneed keeps count itself: a print sent from Kneed takes its grams off the spools it
 * prints from, and a spool taken out of the printer before it is empty goes on the shelf with
 * what is left on it — when it comes back (same material, colour, brand and name), so does its
 * count.
 */

/** A slot as the printer reports it (src-tauri/src/cfs.rs `Spool`). */
export interface PrinterSpool {
    boxId: number;
    /** 1-4. */
    slot: number;
    /** Empty when the slot holds no filament. */
    kind: string;
    color: string;
    vendor: string;
    name: string;
    percent?: number | null;
    tagged: boolean;
    minTemp?: number | null;
    maxTemp?: number | null;
    loaded: boolean;
}

export interface StockSpool {
    id: string;
    kind: string;
    color: string;
    vendor: string;
    name: string;
    /** Filament on a full spool, in grams. */
    weight: number;
    /** Filament left, in grams. */
    remaining: number;
    /** "box-slot" while the spool is in the printer; unset on the shelf. */
    slot?: string;
    /** When it came off the printer, for picking the latest of two look-alike spools. */
    shelvedAt?: number;
}

export interface SpoolStock {
    spools: StockSpool[];
}

export const DEFAULT_SPOOL_WEIGHT = 1000;
export const SPOOL_WEIGHTS = [250, 500, 750, 1000, 2000, 3000] as const;
/** Spools with less than this left count as used up and leave the shelf. */
export const EMPTY_GRAMS = 5;

export const slotKey = (boxId: number, slot: number) => `${boxId}-${slot}`;

/** What makes two spools look alike: material, colour, brand and name. */
export const spoolLook = (s: Pick<StockSpool, "kind" | "color" | "vendor" | "name">) =>
    [s.kind, s.color, s.vendor, s.name].map((v) => v.trim().toLowerCase()).join("|");

let counter = 0;
const newId = () => `s${Date.now().toString(36)}${(counter++).toString(36)}`;

export const emptyStock = (): SpoolStock => ({ spools: [] });

export function spoolIn(stock: SpoolStock, key: string): StockSpool | undefined {
    return stock.spools.find((s) => s.slot === key);
}

const shelve = (spool: StockSpool, now: number): StockSpool => ({
    ...spool,
    slot: undefined,
    shelvedAt: now,
});

/** An RFID spool's own count: the printer's percentage of the spool's weight. */
const tagged = (printer: PrinterSpool, weight: number) =>
    printer.tagged && typeof printer.percent === "number" ? (weight * printer.percent) / 100 : undefined;

function arriving(stock: SpoolStock, printer: PrinterSpool, key: string): StockSpool {
    const look = spoolLook(printer);
    const back = stock.spools
        .filter((s) => s.slot === undefined && spoolLook(s) === look && s.remaining > EMPTY_GRAMS)
        .sort((a, b) => (b.shelvedAt ?? 0) - (a.shelvedAt ?? 0))[0];
    const base: StockSpool = back ?? {
        id: newId(),
        kind: printer.kind,
        color: printer.color,
        vendor: printer.vendor,
        name: printer.name,
        weight: DEFAULT_SPOOL_WEIGHT,
        remaining: DEFAULT_SPOOL_WEIGHT,
    };
    return {
        ...base,
        slot: key,
        shelvedAt: undefined,
        remaining: tagged(printer, base.weight) ?? base.remaining,
    };
}

/**
 * Brings the stock in line with what the printer reports. A slot whose spool changed (another
 * material or colour, or empty) puts its old spool on the shelf with what is left on it; the
 * spool now in the slot is the shelf's latest look-alike, or a new full one. An RFID spool takes
 * the printer's own percentage. Used-up spools leave the shelf.
 */
export function syncStock(stock: SpoolStock, printer: readonly PrinterSpool[], now = Date.now()): SpoolStock {
    let spools = [...stock.spools];
    for (const p of printer) {
        const key = slotKey(p.boxId, p.slot);
        const current = spools.find((s) => s.slot === key);
        if (current && p.kind && spoolLook(current) === spoolLook(p)) {
            const own = tagged(p, current.weight);
            if (own !== undefined) spools = spools.map((s) => (s === current ? { ...s, remaining: own } : s));
            continue;
        }
        if (current) spools = spools.map((s) => (s === current ? shelve(s, now) : s));
        if (!p.kind) continue;
        const next = arriving({ spools }, p, key);
        spools = [...spools.filter((s) => s.id !== next.id), next];
    }
    return { spools: spools.filter((s) => s.slot !== undefined || s.remaining > EMPTY_GRAMS) };
}

/** Takes grams off the spools in the given slots ("box-slot" → grams). */
export function consume(stock: SpoolStock, usage: Readonly<Record<string, number>>): SpoolStock {
    return {
        spools: stock.spools.map((s) => {
            const used = s.slot === undefined ? 0 : (usage[s.slot] ?? 0);
            return used > 0 ? { ...s, remaining: Math.max(0, s.remaining - used) } : s;
        }),
    };
}

/** Gives grams back: the part of a stopped print that was never printed. */
export function refund(stock: SpoolStock, usage: Readonly<Record<string, number>>, printedPercent: number) {
    const share = Math.min(1, Math.max(0, 1 - printedPercent / 100));
    const back = Object.fromEntries(Object.entries(usage).map(([key, grams]) => [key, -grams * share]));
    return {
        spools: stock.spools.map((s) => {
            const g = s.slot === undefined ? 0 : (back[s.slot] ?? 0);
            return g < 0 ? { ...s, remaining: Math.min(s.weight, s.remaining - g) } : s;
        }),
    };
}

export interface Shortage {
    key: string;
    spool?: StockSpool;
    needed: number;
    left: number;
}

/** The slots a print needs more from than their spool still holds (or that hold nothing). */
export function shortages(stock: SpoolStock, usage: Readonly<Record<string, number>>): Shortage[] {
    return Object.entries(usage)
        .filter(([, grams]) => grams > 0)
        .map(([key, needed]) => {
            const spool = spoolIn(stock, key);
            return { key, spool, needed, left: spool?.remaining ?? 0 };
        })
        .filter((s) => s.left < s.needed);
}

/** Changes one spool (by id): a new count, a spool size, or a new full spool of it. */
export function updateSpool(
    stock: SpoolStock,
    id: string,
    change: Partial<Pick<StockSpool, "remaining" | "weight">>,
) {
    return {
        spools: stock.spools.map((s) => {
            if (s.id !== id) return s;
            const weight = change.weight ?? s.weight;
            const remaining = Math.min(weight, Math.max(0, change.remaining ?? s.remaining));
            return { ...s, weight, remaining };
        }),
    };
}

/** A fresh, full spool in a slot; the spool that was there goes on the shelf. */
export function newSpoolIn(stock: SpoolStock, key: string, weight = DEFAULT_SPOOL_WEIGHT, now = Date.now()) {
    const current = spoolIn(stock, key);
    if (!current) return stock;
    const fresh: StockSpool = { ...current, id: newId(), weight, remaining: weight, shelvedAt: undefined };
    return syncShelf([...stock.spools.map((s) => (s === current ? shelve(s, now) : s)), fresh]);
}

/** Puts a shelf spool (by id) into a slot instead of the one there, which goes on the shelf. */
export function swapIn(stock: SpoolStock, key: string, id: string, now = Date.now()) {
    const current = spoolIn(stock, key);
    return syncShelf(
        stock.spools.map((s) => {
            if (s.id === id) return { ...s, slot: key, shelvedAt: undefined };
            return s === current ? shelve(s, now) : s;
        }),
    );
}

export function removeSpool(stock: SpoolStock, id: string): SpoolStock {
    return { spools: stock.spools.filter((s) => s.id !== id) };
}

const syncShelf = (spools: StockSpool[]): SpoolStock => ({
    spools: spools.filter((s) => s.slot !== undefined || s.remaining > EMPTY_GRAMS),
});

/** The shelf spools that look like the one in a slot: the choices for "which spool is this?". */
export function lookAlikes(stock: SpoolStock, key: string): StockSpool[] {
    const current = spoolIn(stock, key);
    if (!current) return [];
    return stock.spools.filter((s) => s.slot === undefined && spoolLook(s) === spoolLook(current));
}

/** A stock read back from storage; anything malformed is dropped. */
export function parseStock(text: string | null | undefined): SpoolStock {
    try {
        const data = JSON.parse(text ?? "") as { spools?: unknown };
        if (!Array.isArray(data.spools)) return emptyStock();
        return {
            spools: data.spools.filter(
                (s): s is StockSpool =>
                    typeof s === "object" &&
                    s !== null &&
                    typeof (s as StockSpool).id === "string" &&
                    typeof (s as StockSpool).kind === "string" &&
                    Number.isFinite((s as StockSpool).remaining) &&
                    Number.isFinite((s as StockSpool).weight),
            ),
        };
    } catch {
        return emptyStock();
    }
}

/**
 * The slot usage of a print: the grams of each of the G-code's filaments, on the CFS slot it
 * prints from (`cfsSlots`, 1-4 of the first CFS), or on the spool holder when there is none.
 */
export function printUsage(
    slotGrams: readonly number[],
    totalGrams: number | undefined,
    cfsSlots: readonly number[],
) {
    const grams = slotGrams.length > 0 ? slotGrams : totalGrams ? [totalGrams] : [];
    const usage: Record<string, number> = {};
    grams.forEach((g, i) => {
        const key = cfsSlots.length > 0 ? slotKey(1, cfsSlots[i] ?? cfsSlots[0]) : slotKey(0, 1);
        usage[key] = (usage[key] ?? 0) + g;
    });
    return usage;
}
