// Part of the Kneed project, under the AGPL-3.0 License.
//
// Prepares src-tauri/resources for the "Printen" tab:
//   profiles/  OrcaSlicer's Creality profiles with every `inherits` chain resolved, plus
//              catalog.json listing the printers, processes and filaments the UI offers.
//   orca/      (with --orca, Windows) OrcaSlicer itself, unpacked from its installer, so the
//              Kneed installer carries the slicer and needs nothing else on the machine.
//
// Usage: node scripts/fetch-slicer.mjs [--orca]

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ORCA_VERSION = "2.5.4";
const ORCA_REPO = "https://github.com/SoftFever/OrcaSlicer";
const VENDOR = "Creality";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const resources = path.join(root, "src-tauri", "resources");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "kneed-orca-"));

function run(cmd, args, cwd) {
    execFileSync(cmd, args, { cwd, stdio: "inherit" });
}

function fetchProfileSources() {
    const src = path.join(work, "src");
    run("git", [
        "clone",
        "--quiet",
        "--depth",
        "1",
        "--filter=blob:none",
        "--sparse",
        "-b",
        `v${ORCA_VERSION}`,
        ORCA_REPO,
        src,
    ]);
    run("git", ["sparse-checkout", "set", `resources/profiles/${VENDOR}`], src);
    return path.join(src, "resources", "profiles", VENDOR);
}

function loadProfiles(vendorDir) {
    const index = new Map();
    for (const kind of ["machine", "process", "filament"]) {
        const dir = path.join(vendorDir, kind);
        for (const file of fs.readdirSync(dir, { recursive: true })) {
            if (!String(file).endsWith(".json")) continue;
            try {
                const json = JSON.parse(fs.readFileSync(path.join(dir, String(file)), "utf8"));
                if (json.name) index.set(`${kind}|${json.name}`, json);
            } catch {
                // A malformed upstream file is skipped rather than failing the build.
            }
        }
    }
    return index;
}

function resolve(index, kind, name, depth = 0) {
    const json = index.get(`${kind}|${name}`);
    if (!json || depth > 20) return undefined;
    const base = json.inherits ? resolve(index, kind, json.inherits, depth + 1) : {};
    if (base === undefined) return undefined;
    const merged = { ...base, ...json };
    delete merged.inherits;
    return merged;
}

/**
 * Values some Creality profiles carry outside the range OrcaSlicer's own command line accepts
 * (the GUI clamps them silently; --slice refuses with "Invalid parameter value(s)"). The K2's
 * CFS cutter retraction is 30 where Orca 2.5.4 allows 10..18; the Sermoon D3 Pro leaves it empty.
 * Each entry: [min, max, the value for an empty or non-numeric one (Orca's own default)].
 */
const RANGES = { retraction_distances_when_cut: [10, 18, 18] };

function clampRanges(json) {
    for (const [key, [min, max, fallback]] of Object.entries(RANGES)) {
        if (json[key] === undefined) continue;
        const clamp = (v) => {
            const n = Number.parseFloat(v);
            return String(Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback);
        };
        json[key] = Array.isArray(json[key]) ? json[key].map(clamp) : clamp(json[key]);
    }
    return json;
}

function safeName(name) {
    return name.replace(/[^A-Za-z0-9 .\-_@()]/g, "_");
}

function writeProfiles(index) {
    const out = path.join(resources, "profiles");
    fs.rmSync(out, { recursive: true, force: true });
    const catalog = { orcaVersion: ORCA_VERSION, printers: [], processes: [], filaments: [] };
    const listFor = { machine: catalog.printers, process: catalog.processes, filament: catalog.filaments };
    for (const [key, json] of [...index.entries()].sort()) {
        const [kind, name] = key.split("|");
        if (json.instantiation !== "true") continue;
        const resolved = resolve(index, kind, name);
        if (!resolved) continue;
        clampRanges(resolved);
        const file = `${kind}/${safeName(name)}.json`;
        fs.mkdirSync(path.join(out, kind), { recursive: true });
        fs.writeFileSync(path.join(out, file), JSON.stringify(resolved));
        listFor[kind].push(catalogEntry(name, file, resolved));
    }
    // A printer no quality or no filament lists as compatible could not be sliced: leave it out.
    const usable = (printer) =>
        catalog.processes.some((p) => p.compatible.includes(printer.name)) &&
        catalog.filaments.some((f) => f.compatible.includes(printer.name));
    catalog.printers = catalog.printers.filter(usable);
    fs.writeFileSync(path.join(out, "catalog.json"), JSON.stringify(catalog));
    console.log(
        `profielen: ${catalog.printers.length} printers, ${catalog.processes.length} kwaliteiten, ${catalog.filaments.length} filamenten`,
    );
}

function catalogEntry(name, file, json) {
    return {
        name,
        file,
        printerModel: json.printer_model,
        nozzle: json.nozzle_diameter?.[0],
        bed: json.printable_area,
        height: json.printable_height,
        compatible: json.compatible_printers ?? [],
        layerHeight: json.layer_height,
        filamentType: json.filament_type?.[0],
    };
}

async function fetchOrcaWindows() {
    const asset = `OrcaSlicer_Windows_Installer_V${ORCA_VERSION}_x64.exe`;
    const url = `${ORCA_REPO}/releases/download/v${ORCA_VERSION}/${asset}`;
    const installer = path.join(work, asset);
    console.log(`OrcaSlicer downloaden: ${url}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`download mislukt: ${response.status}`);
    fs.writeFileSync(installer, Buffer.from(await response.arrayBuffer()));

    const out = path.join(resources, "orca");
    fs.rmSync(out, { recursive: true, force: true });
    // The installer is an NSIS package: 7-Zip unpacks it without running it.
    run("7z", ["x", "-y", `-o${out}`, installer]);
    for (const leftover of ["$PLUGINSDIR", "uninst.exe", "Uninstall.exe"]) {
        fs.rmSync(path.join(out, leftover), { recursive: true, force: true });
    }
    if (!fs.existsSync(path.join(out, "orca-slicer.exe"))) {
        throw new Error("orca-slicer.exe niet gevonden na uitpakken");
    }
}

try {
    writeProfiles(loadProfiles(fetchProfileSources()));
    if (process.argv.includes("--orca")) await fetchOrcaWindows();
} finally {
    fs.rmSync(work, { recursive: true, force: true });
}
