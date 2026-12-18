// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/**
 * Kneed's own icons for the tools people use most, drawn in one style — thin strokes in the
 * text colour, faces a light tint of it — the way Shapr3D draws its tools. They replace the
 * inherited icons of the same name, which mix flat, filled and coloured 3D pictures.
 *
 * Each entry is the inside of a 24 × 24 drawing. `F` marks a tinted face.
 */
const F = 'fill="currentColor" fill-opacity="0.16"';
const DASH = 'stroke-dasharray="2 2"';
const CUBE = "M12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5Z";
const CUBE_TOP = "M4 7.5 12 12 20 7.5M12 12V21";

export const LINE_ICONS: Readonly<Record<string, string>> = {
    "icon-sketchNew": `<path ${F} d="M12 10 21 14.5 12 19 3 14.5Z"/><path d="M18 2.5v6M15 5.5h6"/>`,
    "icon-sketchEdit": `<path ${F} d="M12 10 21 14.5 12 19 3 14.5Z"/><path d="M9 15.5 10 12 18.5 3.5 21 6 12.5 14.5Z"/>`,
    "icon-image": `<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m3 17 5-5 4 4 3-3 6 6"/>`,
    "icon-prism": `<path ${F} d="M12 14 19.5 17.5 12 21 4.5 17.5Z"/><path d="M12 17.5V3.5M8.5 7 12 3.5 15.5 7"/>`,
    "icon-pressPull": `<path ${F} d="M12 9.5 19.5 13 12 16.5 4.5 13Z"/><path d="M12 9.5V2.5M9.5 5 12 2.5 14.5 5M12 16.5v5M9.5 19 12 21.5 14.5 19"/>`,
    "icon-box": `<path ${F} d="${CUBE}"/><path d="${CUBE_TOP}"/>`,
    "icon-cylinder": `<ellipse ${F} cx="12" cy="6" rx="7" ry="2.6"/><path d="M5 6v12a7 2.6 0 0 0 14 0V6"/>`,
    "icon-sphere": `<circle ${F} cx="12" cy="12" r="8.5"/><path d="M3.5 12a8.5 3 0 0 0 17 0"/><path ${DASH} d="M3.5 12a8.5 3 0 0 1 17 0"/>`,
    "icon-cone": `<path ${F} d="M12 3.5 19 18a7 2.6 0 0 1-14 0Z"/><path d="M5 18a7 2.6 0 0 1 14 0"/>`,
    "icon-text": `<path d="M5 5h14M12 5v15M9 20h6"/>`,
    "icon-revolve": `<path ${DASH} d="M12 2v20"/><path ${F} d="M12 5h3.5l2 14H12"/><path d="M19.5 12.5a7.5 3 0 1 1-7.5-3"/><path d="m10.2 7.6 1.8 1.9-1.9 1.8"/>`,
    "icon-loft": `<path ${F} d="M12 3 16.5 5.5 12 8 7.5 5.5ZM4 18a8 3 0 0 0 16 0 8 3 0 0 0-16 0Z"/><path d="M4 18 7.5 5.5M20 18 16.5 5.5"/>`,
    "icon-sweep": `<circle ${F} cx="6" cy="17" r="3.2"/><path ${DASH} d="M6 17c5 0 6-11 13-11"/><path d="m16.5 3.5 2.8 2.5-2.6 2.8"/>`,
    "icon-fillet": `<path ${F} d="M4 21V11a7 7 0 0 1 7-7h10v17Z"/><path stroke-width="2.4" d="M4 11a7 7 0 0 1 7-7"/>`,
    "icon-chamfer": `<path ${F} d="M4 21V10l6-6h11v17Z"/><path stroke-width="2.4" d="m4 10 6-6"/>`,
    "icon-hole": `<rect ${F} x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="2.2"/>`,
    "icon-helix": `<rect ${F} x="8" y="3" width="8" height="18" rx="1"/><path d="m8 8 8-2.5M8 12.5 16 10M8 17l8-2.5"/>`,
    "icon-shell": `<path ${F} d="${CUBE}"/><path d="${CUBE_TOP}"/><path d="M12 5.2 16.4 7.5 12 9.8 7.6 7.5Z"/>`,
    "icon-mirror": `<path ${DASH} d="M12 2v20"/><path ${F} d="M9 6v12H3Z"/><path d="M15 6v12h6Z"/>`,
    "icon-array": `<rect ${F} x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/>`,
    "icon-rotate": `<path d="M19.5 13A7.5 7.5 0 1 1 17 6.4"/><path d="m17.8 2.6-.6 3.9 3.9.5"/>`,
    "icon-split": `<path ${F} d="M3 5h7v14H3Z"/><path d="M14 5h7v14h-7Z"/><path ${DASH} d="M12 2v20"/>`,
    "icon-elephantFoot": `<path ${F} d="M6 4h12v11.5L15.5 18h-7L6 15.5Z"/><path stroke-width="2.4" d="M6 15.5 8.5 18M18 15.5 15.5 18"/><path d="M3 21h18"/>`,
    "icon-supportBlocker": `<rect ${F} x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2"/><circle cx="12" cy="12" r="5"/><path d="M8.5 15.5l7-7"/>`,
    "icon-supportEnforcer": `<rect ${F} x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2"/><path d="M8 20V11M12 20V8M16 20V11M6 11h4M14 11h4M10 8h4"/>`,
    "icon-partPrintSettings": `<rect ${F} x="3" y="3" width="18" height="18" rx="2"/><rect x="6.5" y="6.5" width="11" height="11"/><path d="M6.5 13l6.5-6.5M10.5 17.5l7-7"/>`,
    "icon-heart": `<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>`,
    "icon-more": `<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>`,
    "icon-printBox": `<rect ${F} x="3.5" y="10" width="17" height="10" rx="1.5"/><path d="M7 10v4M17 10v4"/><rect x="2.5" y="4" width="19" height="3" rx="1"/>`,
    "icon-bolt": `<path ${F} d="M7 3h10l2 3-2 3H7L5 6Z"/><path d="M10 9v12h4V9M10 13.5l4-1.5M10 17.5l4-1.5"/>`,
    "icon-calibration": `<rect ${F} x="7" y="14" width="10" height="7" rx="1"/><rect x="7" y="7" width="10" height="7" rx="1"/><path d="M9 3.5h6M12 3.5V7M17 9.5l2.5 2"/>`,
    "icon-fit": `<rect ${F} x="3" y="9" width="18" height="12" rx="1.5"/><rect x="8.5" y="3" width="7" height="12" rx="1"/><path d="M7 13v4M17 13v4"/>`,
    "icon-library": `<rect ${F} x="3" y="4" width="5" height="16" rx="1"/><rect x="9.5" y="4" width="5" height="16" rx="1"/><path d="M16.5 5.5l3.5-1 3 15-3.5 1Z"/>`,
    "icon-librarySave": `<rect ${F} x="3" y="4" width="5" height="16" rx="1"/><path d="M15 6v9M11 11l4 4 4-4M11 20h8"/>`,
    "icon-hinge": `<rect ${F} x="2.5" y="5" width="8" height="14" rx="1"/><rect x="13.5" y="5" width="8" height="14" rx="1"/><rect x="10.5" y="3.5" width="3" height="17" rx="1.5"/><circle cx="6.5" cy="9" r="1"/><circle cx="6.5" cy="15" r="1"/><circle cx="17.5" cy="9" r="1"/><circle cx="17.5" cy="15" r="1"/>`,
    "icon-paste": `<rect ${F} x="5" y="4" width="14" height="17" rx="1.5"/><rect x="8.5" y="2.5" width="7" height="3.5" rx="1"/><path d="M8.5 11h7M8.5 15h5"/>`,
    "icon-arrangeOnBed": `<rect ${F} x="3" y="11" width="5" height="6" rx="1"/><rect x="9.5" y="8" width="5" height="9" rx="1"/><rect x="16" y="12" width="5" height="5" rx="1"/><path d="M2 20.5h20"/>`,
    "icon-scale": `<rect ${F} x="3" y="12" width="9" height="9" rx="1"/><path d="M3 8V4a1 1 0 0 1 1-1h4M16 3h4a1 1 0 0 1 1 1v4M21 16v4a1 1 0 0 1-1 1h-4M12 12l8-8M15 4h5v5"/>`,
    "icon-dropToBed": `<rect ${F} x="8" y="11" width="8" height="6" rx="1"/><path d="M3 20h18M12 2.5v6M9.5 6.5 12 9l2.5-2.5"/>`,
    "icon-move": `<path d="M12 3v18M3 12h18M9.5 5.5 12 3l2.5 2.5M9.5 18.5 12 21l2.5-2.5M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5"/>`,
    "icon-booleanFuse": `<path ${F} d="M3 3h12v6h6v12H9v-6H3Z"/>`,
    "icon-booleanCut": `<path ${F} d="M3 3h12v6H9v6H3Z"/><path ${DASH} d="M15 9h6v12H9v-6"/>`,
    "icon-booleanCommon": `<path ${DASH} d="M9 9V3H3v12h6M15 15v6h6V9h-6"/><path ${F} d="M9 9h6v6H9Z"/>`,
    "icon-measureLength": `<rect ${F} x="2.5" y="8" width="19" height="8" rx="1"/><path d="M6.5 8v3M10.5 8v4.5M14.5 8v3M18.5 8v4.5"/>`,
    "icon-measureAngle": `<path d="M4 19h17M4 19 15.5 5"/><path d="M11 19a7 7 0 0 0-1.6-4.4"/>`,
    "icon-section": `<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M12 9l5-5M12 15l8-8M12 20l8-8M17 20l3-3"/>`,
    "icon-print": `<path d="M3 21V3h18v18M2 21h20M3 7.5h18"/><path d="M10.5 7.5h3L12 10Z"/><rect ${F} x="8.5" y="15" width="7" height="6"/>`,
    "icon-import": `<path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 3v12M8 11l4 4 4-4"/>`,
    "icon-export": `<path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 15V3M8 7l4-4 4 4"/>`,
    "icon-copy": `<rect ${F} x="8" y="8" width="13" height="13" rx="1.5"/><path d="M16 8V4.5A1.5 1.5 0 0 0 14.5 3h-10A1.5 1.5 0 0 0 3 4.5v10A1.5 1.5 0 0 0 4.5 16H8"/>`,
    "icon-delete": `<path d="M4 6h16M9 6V4h6v2M6 6l1 14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-14M10 10v7M14 10v7"/>`,
    "icon-eye": `<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>`,
    "icon-eye-slash": `<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/><path d="m4 4 16 16"/>`,
    "icon-draft": `<path ${F} d="M6 20 9.5 4H20v16Z"/><path ${DASH} d="M6 20V4"/>`,
    "icon-offsetFace": `<path ${F} d="M3 6h10v12H3Z"/><path ${DASH} d="M13 6h6v12h-6"/><path d="M13 12h8M18.5 9.5 21 12l-2.5 2.5"/>`,
    "icon-fillet2D": `<path ${DASH} d="M4 11V4h7"/><path d="M4 21V11M11 4h10"/><path stroke-width="2.4" d="M4 11a7 7 0 0 1 7-7"/>`,
    "icon-chamfer2D": `<path ${DASH} d="M4 10V4h6"/><path d="M4 21V10M10 4h11"/><path stroke-width="2.4" d="m4 10 6-6"/>`,
    "icon-offset": `<path d="M4 21C4 11 11 4 21 4"/><path ${DASH} d="M10 21c0-6.5 4.5-11 11-11"/>`,
    "icon-dimension": `<path d="M4 8v12M20 8v12M4 14h16M7 11.5 4 14l3 2.5M17 11.5l3 2.5-3 2.5"/>`,
    "icon-layer-group": `<path ${F} d="M12 3.5 21 8 12 12.5 3 8Z"/><path d="m3 12 9 4.5 9-4.5M3 16l9 4.5 9-4.5"/>`,
    "icon-lock": `<rect ${F} x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>`,
    "icon-unlock": `<rect ${F} x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 7.7-1.6"/>`,
    "icon-home": `<path d="M3 11 12 3.5 21 11M5.5 9v11h5v-6h3v6h5V9"/>`,
    "icon-Directory-tree": `<rect x="3" y="4" width="18" height="16" rx="2"/><path ${F} d="M3 6a2 2 0 0 1 2-2h4v16H5a2 2 0 0 1-2-2Z"/>`,
    "icon-save": `<path d="M4 5a1 1 0 0 1 1-1h11l4 4v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><path d="M8 4v4.5h7V4"/><rect ${F} x="7" y="13" width="10" height="7"/>`,
    "icon-download": `<path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 3v12M8 11l4 4 4-4"/>`,
    "icon-undo": `<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>`,
    "icon-redo": `<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>`,
    "icon-line": `<path d="M5 19 19 5"/><circle ${F} cx="5" cy="19" r="1.8"/><circle ${F} cx="19" cy="5" r="1.8"/>`,
    "icon-rect": `<rect ${F} x="4" y="6" width="16" height="12" rx="0.5"/>`,
    "icon-arc": `<path d="M4 18a8 8 0 0 1 16 0"/><circle ${F} cx="4" cy="18" r="1.8"/><circle ${F} cx="20" cy="18" r="1.8"/>`,
    "icon-circle": `<circle ${F} cx="12" cy="12" r="8"/><path d="M12 12h8"/>`,
    "icon-point": `<circle ${F} cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>`,
    "icon-trim": `<path d="M4 20 20 4"/><path ${DASH} d="M4 4l6.5 6.5"/><path d="m13.5 13.5 6.5 6.5"/>`,
    "icon-extend": `<path d="M20 4v16"/><path d="M4 12h8"/><path ${DASH} d="M12 12h6"/><path d="m15.5 9.5 2.5 2.5-2.5 2.5"/>`,
    "icon-sew": `<path ${F} d="M3 6h8v12H3Z"/><path ${F} d="M13 6h8v12h-8Z"/><path d="M10 9h4M10 12h4M10 15h4"/>`,
    "icon-simplify": `<path ${DASH} d="M3 18 7 10l4 4 4-8 6 6"/><path d="M3 18 21 12"/>`,
    "icon-explode": `<path ${F} d="M4 4h6v6H4ZM14 14h6v6h-6Z"/><path d="M14 4h6v6h-6ZM4 14h6v6H4Z"/>`,
    "icon-removeSubShape": `<path ${F} d="${CUBE}"/><path d="${CUBE_TOP}"/><path d="M15 15h6"/>`,
    "icon-removeFeature": `<path ${F} d="M4 21V11a7 7 0 0 1 7-7h10v17Z"/><path d="m14 11 5 5M19 11l-5 5"/>`,
    "icon-toPoly": `<path d="M4 18V9l5-5h11"/><circle ${F} cx="4" cy="18" r="1.8"/><circle ${F} cx="20" cy="4" r="1.8"/>`,
    "icon-compound": `<path ${F} d="M7 3.5 11 6v4.5L7 13l-4-2.5V6Z"/><path ${F} d="M17 3.5 21 6v4.5L17 13l-4-2.5V6Z"/><path ${F} d="M12 11.5l4 2.5v4.5L12 21l-4-2.5V14Z"/>`,
    "icon-toFace": `<path d="M4 18 8 6h12l-4 12Z"/><path ${F} d="M8.5 15.5 11 8.5h6.5L15 15.5Z"/>`,
    "icon-toShell": `<path d="${CUBE}"/><path ${F} d="M4 7.5 12 12 20 7.5 12 3Z"/><path d="M12 12V21"/>`,
    "icon-toSolid": `<path ${F} d="${CUBE}"/><path ${F} d="M4 7.5 12 12 20 7.5 12 3Z"/><path d="M12 12V21"/>`,
    "icon-dynamicPlane": `<path ${F} d="M12 9 21 13.5 12 18 3 13.5Z"/><path d="M9 3h6l-3 4Z"/>`,
    "icon-setWorkingPlane": `<path ${F} d="M12 6 21 10.5 12 15 3 10.5Z"/><path d="M12 15v6M9.5 18.5 12 21l2.5-2.5"/>`,
    "icon-alignWorkingPlane": `<path ${F} d="M12 8 21 12.5 12 17 3 12.5Z"/><path d="M12 12.5V3M9.5 5.5 12 3l2.5 2.5"/>`,
    "icon-fromSection": `<path ${F} d="${CUBE}"/><path d="M2 12.5h20"/><path ${DASH} d="${CUBE_TOP}"/>`,
    "icon-curveProject": `<path d="M5 6c3-3 11-3 14 0"/><path ${F} d="M12 14 21 18 12 22 3 18Z"/><path ${DASH} d="M5 6v12M19 6v12"/>`,
    "icon-group": `<rect ${DASH} x="2.5" y="2.5" width="19" height="19" rx="2"/><rect ${F} x="6" y="6" width="5" height="5" rx="1"/><circle cx="15.5" cy="15.5" r="2.8"/>`,
    "icon-subShape": `<path d="${CUBE}"/><path d="${CUBE_TOP}"/><path ${F} stroke-width="2.4" d="M4 7.5 12 12 20 7.5 12 3Z"/>`,
    "icon-measureSelect": `<path ${F} d="M5 3 19 11.5 12.5 13 9.5 19.5Z"/>`,
    "icon-dDimension": `<path d="M4 8v12M20 8v12M4 14h16M7 11.5 4 14l3 2.5M17 11.5l3 2.5-3 2.5"/>`,
    "icon-dRadius": `<circle ${F} cx="12" cy="12" r="8.5"/><path d="M12 12 18 6M15 6h3v3"/>`,
    "icon-dAngle": `<path d="M4 19h17M4 19 15.5 5"/><path d="M11 19a7 7 0 0 0-1.6-4.4"/>`,
    "icon-act": `<rect ${F} x="3" y="7" width="13" height="10" rx="2"/><path d="m16 10.5 5-3v9l-5-3"/>`,
    "icon-thickSolid": `<path ${F} d="M3 14h18v5H3Z"/><path d="M3 9h18"/><path d="M12 5v4M10 7l2-2 2 2"/>`,
    "icon-rib": `<path d="M3 20V8M21 20V8M3 20h18"/><path ${F} d="M10.5 20V11h3v9Z"/>`,
    "icon-paintBucket": `<path ${F} d="M4 11 11 4l7 7-7 7Z"/><path d="M8 2.5 11 4M19 15s2 2.5 2 4a2 2 0 0 1-4 0c0-1.5 2-4 2-4Z"/>`,
    "icon-tag": `<path ${F} d="M3 4v7l9.5 9.5 8-8L11 3H4Z"/><circle cx="7.5" cy="7.5" r="1.5"/>`,
    "icon-search": `<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>`,
    "icon-zoomin": `<circle ${F} cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.5v6M7.5 10.5h6"/>`,
    "icon-zoomout": `<circle ${F} cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.5 10.5h6"/>`,
    "icon-fitcontent": `<path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><rect ${F} x="8" y="8" width="8" height="8" rx="1"/>`,
    "icon-orthographic": `<path ${F} d="M4 8h12v12H4Z"/><path d="M4 8l4-4h12v12l-4 4M16 8l4-4"/>`,
    "icon-perspective": `<path ${F} d="M3 7h12v13H3Z"/><path d="M3 7l6-3h11v10l-5 6M15 7l5-3"/>`,
    "icon-plus": `<path d="M12 5v14M5 12h14"/>`,
    "icon-confirm": `<path stroke-width="2" d="m5.5 12.5 4.5 4.5 8.5-9.5"/>`,
    "icon-cancel": `<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>`,
    "icon-times": `<path d="m6 6 12 12M18 6 6 18"/>`,
    "icon-back": `<path d="M15 5 8 12l7 7"/>`,
    "icon-folder": `<path ${F} d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/>`,
    "icon-folder-plus": `<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M12 10v6M9 13h6"/>`,
    "icon-expand": `<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m8 10 4 4 4-4"/>`,
    "icon-unexpand": `<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m8 14 4-4 4 4"/>`,
};

const SYMBOL_PREFIX = "kneed-";
const SHEET_ID = "kneed-line-icons";

/** The symbol a line icon is drawn from, or undefined when the name has none. */
export function lineIconSymbol(name: string): string | undefined {
    if (!(name in LINE_ICONS)) return undefined;
    installLineIcons();
    return `${SYMBOL_PREFIX}${name}`;
}

/** Puts the line icons into the page once, as symbols beside the inherited icon font. */
export function installLineIcons(): void {
    if (typeof document === "undefined" || document.getElementById(SHEET_ID)) return;
    const symbols = Object.entries(LINE_ICONS)
        .map(
            ([name, body]) =>
                `<symbol id="${SYMBOL_PREFIX}${name}" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</g></symbol>`,
        )
        .join("");
    const sheet = document.createElement("div");
    sheet.id = SHEET_ID;
    sheet.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    sheet.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${symbols}</svg>`;
    document.body.append(sheet);
}
