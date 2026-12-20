// Part of the Kneed project, under the AGPL-3.0 License.
//
// Every slicer setting the "Alle instellingen" window offers, under the tabs OrcaSlicer and
// Creality Print use. A setting is named by OrcaSlicer's own key, so what is changed here is
// written straight over the chosen profile's value before slicing (src-tauri/src/slicer.rs).

/** How a value is typed and checked. */
export type SlicerSettingKind =
    /** A plain number: "0.2". */
    | "number"
    /** A percentage, stored with its sign: "15%". */
    | "percent"
    /** A number or a percentage of something else: "0.42" or "105%". */
    | "numberOrPercent"
    /** On or off: "1" or "0". */
    | "toggle"
    /** One of a fixed list. */
    | "choice";

export type SlicerProfile = "process" | "filament" | "printer";

export interface SlicerSetting {
    key: string;
    /** Which profile the key lives in. */
    profile: SlicerProfile;
    kind: SlicerSettingKind;
    nl: string;
    en: string;
    /** "mm", "mm/s", "°C" … shown after the box. */
    unit?: string;
    /** For a choice: OrcaSlicer's value and what it is called here. */
    options?: readonly (readonly [value: string, nl: string, en: string])[];
    /** Other keys that take the same value (the four bed-plate temperatures). */
    also?: readonly string[];
}

export interface SlicerSettingGroup {
    nl: string;
    en: string;
    settings: SlicerSetting[];
}

export interface SlicerSettingTab {
    id: string;
    nl: string;
    en: string;
    groups: SlicerSettingGroup[];
}

type Options = NonNullable<SlicerSetting["options"]>;

const n = (key: string, nl: string, en: string, unit?: string): SlicerSetting => ({
    key,
    profile: "process",
    kind: "number",
    nl,
    en,
    unit,
});
const pc = (key: string, nl: string, en: string): SlicerSetting => ({
    key,
    profile: "process",
    kind: "percent",
    nl,
    en,
});
const np = (key: string, nl: string, en: string, unit: string): SlicerSetting => ({
    key,
    profile: "process",
    kind: "numberOrPercent",
    nl,
    en,
    unit,
});
const t = (key: string, nl: string, en: string): SlicerSetting => ({
    key,
    profile: "process",
    kind: "toggle",
    nl,
    en,
});
const c = (key: string, nl: string, en: string, options: Options): SlicerSetting => ({
    key,
    profile: "process",
    kind: "choice",
    nl,
    en,
    options,
});
const filament = (setting: SlicerSetting, also?: readonly string[]): SlicerSetting => ({
    ...setting,
    profile: "filament",
    also,
});

const SURFACE_PATTERNS: Options = [
    ["monotonic", "Monotoon", "Monotonic"],
    ["monotonicline", "Monotone lijn", "Monotonic line"],
    ["zig-zag", "Zigzag", "Rectilinear"],
    ["alignedrectilinear", "Uitgelijnde lijnen", "Aligned rectilinear"],
    ["concentric", "Concentrisch", "Concentric"],
    ["hilbertcurve", "Hilbert-kromme", "Hilbert curve"],
    ["archimedeanchords", "Spiraal", "Archimedean chords"],
    ["octagramspiral", "Achthoekspiraal", "Octagram spiral"],
];

const INFILL_PATTERN_OPTIONS: Options = [
    ["grid", "Raster", "Grid"],
    ["gyroid", "Gyroïde", "Gyroid"],
    ["cubic", "Kubisch", "Cubic"],
    ["adaptivecubic", "Adaptief kubisch", "Adaptive cubic"],
    ["honeycomb", "Honingraat", "Honeycomb"],
    ["3dhoneycomb", "3D-honingraat", "3D honeycomb"],
    ["crosshatch", "Kruisarcering", "Cross hatch"],
    ["lightning", "Bliksem", "Lightning"],
    ["line", "Lijnen", "Line"],
    ["zig-zag", "Zigzag", "Rectilinear"],
    ["alignedrectilinear", "Uitgelijnde lijnen", "Aligned rectilinear"],
    ["triangles", "Driehoeken", "Triangles"],
    ["tri-hexagon", "Driehoek-zeshoek", "Tri-hexagon"],
    ["concentric", "Concentrisch", "Concentric"],
    ["supportcubic", "Steun-kubisch", "Support cubic"],
    ["hilbertcurve", "Hilbert-kromme", "Hilbert curve"],
    ["archimedeanchords", "Spiraal", "Archimedean chords"],
    ["octagramspiral", "Achthoekspiraal", "Octagram spiral"],
];

const quality: SlicerSettingTab = {
    id: "quality",
    nl: "Kwaliteit",
    en: "Quality",
    groups: [
        {
            nl: "Laaghoogte",
            en: "Layer height",
            settings: [
                n("layer_height", "Laaghoogte", "Layer height", "mm"),
                n("initial_layer_print_height", "Hoogte eerste laag", "First layer height", "mm"),
            ],
        },
        {
            nl: "Lijnbreedte",
            en: "Line width",
            settings: [
                np("line_width", "Standaard", "Default", "mm"),
                np("initial_layer_line_width", "Eerste laag", "First layer", "mm"),
                np("outer_wall_line_width", "Buitenwand", "Outer wall", "mm"),
                np("inner_wall_line_width", "Binnenwand", "Inner wall", "mm"),
                np("top_surface_line_width", "Bovenvlak", "Top surface", "mm"),
                np("sparse_infill_line_width", "Vulling", "Sparse infill", "mm"),
                np("internal_solid_infill_line_width", "Dichte vulling", "Internal solid infill", "mm"),
                np("support_line_width", "Ondersteuning", "Support", "mm"),
            ],
        },
        {
            nl: "Naad",
            en: "Seam",
            settings: [
                c("seam_position", "Plaats van de naad", "Seam position", [
                    ["aligned", "Uitgelijnd", "Aligned"],
                    ["nearest", "Dichtstbij", "Nearest"],
                    ["back", "Achterkant", "Back"],
                    ["random", "Willekeurig", "Random"],
                ]),
                t("staggered_inner_seams", "Naden binnenwanden verspringen", "Staggered inner seams"),
                np("seam_gap", "Naadopening", "Seam gap", "mm"),
                c("seam_slope_type", "Schuine naad (scarf)", "Scarf joint seam", [
                    ["none", "Uit", "None"],
                    ["external", "Alleen buitenwand", "Contour"],
                    ["all", "Buitenwand en gaten", "Contour and hole"],
                ]),
                t("seam_slope_conditional", "Schuine naad alleen waar nodig", "Conditional scarf joint"),
                t("role_based_wipe_speed", "Veegsnelheid volgt het onderdeel", "Role-based wipe speed"),
                np("wipe_speed", "Veegsnelheid", "Wipe speed", "mm/s"),
                t("wipe_on_loops", "Vegen op lussen", "Wipe on loops"),
                t("wipe_before_external_loop", "Vegen vóór buitenwand", "Wipe before external loop"),
            ],
        },
        {
            nl: "Precisie",
            en: "Precision",
            settings: [
                n("slice_closing_radius", "Sluitstraal bij slicen", "Slice gap closing radius", "mm"),
                n("resolution", "Resolutie", "Resolution", "mm"),
                t("enable_arc_fitting", "Bogen (G2/G3) gebruiken", "Arc fitting"),
                n("xy_hole_compensation", "XY-correctie gaten", "X-Y hole compensation", "mm"),
                n("xy_contour_compensation", "XY-correctie omtrek", "X-Y contour compensation", "mm"),
                n("elefant_foot_compensation", "Olifantenvoet-correctie", "Elephant foot compensation", "mm"),
                n(
                    "elefant_foot_compensation_layers",
                    "Lagen met olifantenvoet-correctie",
                    "Elephant foot compensation layers",
                ),
                t("precise_outer_wall", "Nauwkeurige buitenwand", "Precise wall"),
                t("hole_to_polyhole", "Gaten omzetten naar veelhoek", "Convert holes to polyholes"),
            ],
        },
        {
            nl: "Strijken",
            en: "Ironing",
            settings: [
                c("ironing_type", "Strijken", "Ironing type", [
                    ["no ironing", "Uit", "No ironing"],
                    ["top", "Alle bovenvlakken", "Top surfaces"],
                    ["topmost", "Alleen bovenste vlak", "Topmost surface"],
                    ["solid", "Alle dichte lagen", "All solid layers"],
                ]),
                c("ironing_pattern", "Strijkpatroon", "Ironing pattern", [
                    ["zig-zag", "Zigzag", "Rectilinear"],
                    ["concentric", "Concentrisch", "Concentric"],
                ]),
                np("ironing_speed", "Strijksnelheid", "Ironing speed", "mm/s"),
                pc("ironing_flow", "Strijkdoorvoer", "Ironing flow"),
                n("ironing_spacing", "Strijkafstand", "Ironing line spacing", "mm"),
                n("ironing_angle", "Strijkhoek", "Ironing angle", "°"),
            ],
        },
        {
            nl: "Wanden en vlakken",
            en: "Walls and surfaces",
            settings: [
                c("wall_generator", "Wandberekening", "Wall generator", [
                    ["classic", "Klassiek", "Classic"],
                    ["arachne", "Arachne (wisselende breedte)", "Arachne"],
                ]),
                c("wall_sequence", "Volgorde wanden", "Walls printing order", [
                    ["inner wall/outer wall", "Binnen, dan buiten", "Inner/Outer"],
                    ["outer wall/inner wall", "Buiten, dan binnen", "Outer/Inner"],
                    ["inner-outer-inner wall", "Binnen, buiten, binnen", "Inner/Outer/Inner"],
                ]),
                t("is_infill_first", "Vulling vóór de wanden", "Print infill first"),
                c("wall_direction", "Richting wanden", "Wall loop direction", [
                    ["auto", "Automatisch", "Auto"],
                    ["ccw", "Tegen de klok in", "Counter clockwise"],
                    ["cw", "Met de klok mee", "Clockwise"],
                ]),
                n("print_flow_ratio", "Doorvoerfactor", "Flow ratio"),
                n("top_solid_infill_flow_ratio", "Doorvoer bovenvlak", "Top surface flow ratio"),
                n("bottom_solid_infill_flow_ratio", "Doorvoer ondervlak", "Bottom surface flow ratio"),
                t("only_one_wall_top", "Eén wand op bovenvlakken", "Only one wall on top surfaces"),
                t("only_one_wall_first_layer", "Eén wand op de eerste laag", "Only one wall on first layer"),
                t("detect_overhang_wall", "Overhangende wanden herkennen", "Detect overhang walls"),
                t("make_overhang_printable", "Overhang printbaar maken", "Make overhangs printable"),
                t("reduce_crossing_wall", "Wanden kruisen vermijden", "Avoid crossing walls"),
                t("detect_thin_wall", "Dunne wanden herkennen", "Detect thin walls"),
            ],
        },
        {
            nl: "Bruggen",
            en: "Bridging",
            settings: [
                n("bridge_flow", "Doorvoer brug", "Bridge flow ratio"),
                n("internal_bridge_flow", "Doorvoer interne brug", "Internal bridge flow ratio"),
                pc("bridge_density", "Dichtheid brug", "Bridge density"),
                t("thick_bridges", "Dikke bruggen", "Thick bridges"),
                t("thick_internal_bridges", "Dikke interne bruggen", "Thick internal bridges"),
                n("bridge_angle", "Brughoek (0 = automatisch)", "Bridge direction", "°"),
            ],
        },
    ],
};

const strength: SlicerSettingTab = {
    id: "strength",
    nl: "Sterkte",
    en: "Strength",
    groups: [
        {
            nl: "Wanden",
            en: "Walls",
            settings: [
                n("wall_loops", "Aantal wanden", "Wall loops"),
                t("alternate_extra_wall", "Om de laag een extra wand", "Alternate extra wall"),
            ],
        },
        {
            nl: "Boven- en onderkant",
            en: "Top and bottom shells",
            settings: [
                c("top_surface_pattern", "Patroon bovenvlak", "Top surface pattern", SURFACE_PATTERNS),
                n("top_shell_layers", "Lagen bovenkant", "Top shell layers"),
                n("top_shell_thickness", "Dikte bovenkant", "Top shell thickness", "mm"),
                c("bottom_surface_pattern", "Patroon ondervlak", "Bottom surface pattern", SURFACE_PATTERNS),
                n("bottom_shell_layers", "Lagen onderkant", "Bottom shell layers"),
                n("bottom_shell_thickness", "Dikte onderkant", "Bottom shell thickness", "mm"),
                c(
                    "internal_solid_infill_pattern",
                    "Patroon dichte vulling",
                    "Internal solid infill pattern",
                    SURFACE_PATTERNS,
                ),
                pc(
                    "top_bottom_infill_wall_overlap",
                    "Overlap boven/onder met wand",
                    "Top/bottom infill overlap",
                ),
            ],
        },
        {
            nl: "Vulling",
            en: "Infill",
            settings: [
                pc("sparse_infill_density", "Vulling", "Sparse infill density"),
                c("sparse_infill_pattern", "Vulpatroon", "Sparse infill pattern", INFILL_PATTERN_OPTIONS),
                n("infill_direction", "Richting vulling", "Infill direction", "°"),
                np("infill_anchor", "Lengte vulanker", "Infill anchor length", "mm"),
                np("infill_anchor_max", "Maximale lengte vulanker", "Maximum infill anchor length", "mm"),
                pc("infill_wall_overlap", "Overlap vulling met wand", "Infill/wall overlap"),
                t("infill_combination", "Vullagen samenvoegen", "Infill combination"),
                t(
                    "detect_narrow_internal_solid_infill",
                    "Smalle dichte vulling herkennen",
                    "Detect narrow internal solid infill",
                ),
                c(
                    "ensure_vertical_shell_thickness",
                    "Verticale wanddikte borgen",
                    "Ensure vertical shell thickness",
                    [
                        ["none", "Uit", "None"],
                        ["ensure_critical_only", "Alleen kritieke plekken", "Critical only"],
                        ["ensure_moderate", "Gemiddeld", "Moderate"],
                        ["ensure_all", "Overal", "All"],
                    ],
                ),
                n(
                    "minimum_sparse_infill_area",
                    "Kleinste vlak met vulling",
                    "Minimum sparse infill threshold",
                    "mm²",
                ),
                c("gap_fill_target", "Kieren vullen", "Apply gap fill", [
                    ["everywhere", "Overal", "Everywhere"],
                    ["topbottom", "Alleen boven en onder", "Top and bottom surfaces"],
                    ["nowhere", "Nergens", "Nowhere"],
                ]),
                n("filter_out_gap_fill", "Kleine kieren overslaan", "Filter out tiny gaps", "mm"),
            ],
        },
    ],
};

const speed: SlicerSettingTab = {
    id: "speed",
    nl: "Snelheid",
    en: "Speed",
    groups: [
        {
            nl: "Eerste laag",
            en: "First layer",
            settings: [
                np("initial_layer_speed", "Eerste laag", "First layer", "mm/s"),
                np("initial_layer_infill_speed", "Vulling eerste laag", "First layer infill", "mm/s"),
                np("initial_layer_travel_speed", "Verplaatsen eerste laag", "First layer travel", "mm/s"),
                n("slow_down_layers", "Aantal langzame lagen", "Number of slow layers"),
            ],
        },
        {
            nl: "Overige lagen",
            en: "Other layers",
            settings: [
                n("outer_wall_speed", "Buitenwand", "Outer wall", "mm/s"),
                n("inner_wall_speed", "Binnenwand", "Inner wall", "mm/s"),
                np("small_perimeter_speed", "Kleine omtrekken", "Small perimeters", "mm/s"),
                n("small_perimeter_threshold", "Grens kleine omtrek", "Small perimeters threshold", "mm"),
                n("sparse_infill_speed", "Vulling", "Sparse infill", "mm/s"),
                n("internal_solid_infill_speed", "Dichte vulling", "Internal solid infill", "mm/s"),
                n("top_surface_speed", "Bovenvlak", "Top surface", "mm/s"),
                n("gap_infill_speed", "Kieren vullen", "Gap infill", "mm/s"),
                n("support_speed", "Ondersteuning", "Support", "mm/s"),
                np("support_interface_speed", "Tussenlaag ondersteuning", "Support interface", "mm/s"),
                n("skirt_speed", "Skirt", "Skirt", "mm/s"),
            ],
        },
        {
            nl: "Overhang en bruggen",
            en: "Overhang and bridges",
            settings: [
                t("enable_overhang_speed", "Langzamer bij overhang", "Slow down for overhangs"),
                np("overhang_1_4_speed", "Overhang 10–25%", "Overhang 10–25%", "mm/s"),
                np("overhang_2_4_speed", "Overhang 25–50%", "Overhang 25–50%", "mm/s"),
                np("overhang_3_4_speed", "Overhang 50–75%", "Overhang 50–75%", "mm/s"),
                np("overhang_4_4_speed", "Overhang 75–100%", "Overhang 75–100%", "mm/s"),
                n("bridge_speed", "Brug", "Bridge", "mm/s"),
                np("internal_bridge_speed", "Interne brug", "Internal bridge", "mm/s"),
                t(
                    "slowdown_for_curled_perimeters",
                    "Langzamer bij opkrullende randen",
                    "Slow down for curled perimeters",
                ),
            ],
        },
        {
            nl: "Verplaatsen",
            en: "Travel",
            settings: [
                n("travel_speed", "Verplaatsen", "Travel", "mm/s"),
                n("travel_speed_z", "Verplaatsen in Z (0 = automatisch)", "Z travel", "mm/s"),
            ],
        },
        {
            nl: "Versnelling",
            en: "Acceleration",
            settings: [
                n("default_acceleration", "Standaard", "Normal printing", "mm/s²"),
                n("outer_wall_acceleration", "Buitenwand", "Outer wall", "mm/s²"),
                n("inner_wall_acceleration", "Binnenwand", "Inner wall", "mm/s²"),
                np("bridge_acceleration", "Brug", "Bridge", "mm/s²"),
                np("sparse_infill_acceleration", "Vulling", "Sparse infill", "mm/s²"),
                np("internal_solid_infill_acceleration", "Dichte vulling", "Internal solid infill", "mm/s²"),
                n("initial_layer_acceleration", "Eerste laag", "First layer", "mm/s²"),
                n("top_surface_acceleration", "Bovenvlak", "Top surface", "mm/s²"),
                n("travel_acceleration", "Verplaatsen", "Travel", "mm/s²"),
                t("accel_to_decel_enable", "Afremmen begrenzen", "Enable accel_to_decel"),
                pc("accel_to_decel_factor", "Factor afremmen", "accel_to_decel"),
            ],
        },
        {
            nl: "Schok (jerk)",
            en: "Jerk",
            settings: [
                n("default_jerk", "Standaard", "Default", "mm/s"),
                n("outer_wall_jerk", "Buitenwand", "Outer wall", "mm/s"),
                n("inner_wall_jerk", "Binnenwand", "Inner wall", "mm/s"),
                n("infill_jerk", "Vulling", "Infill", "mm/s"),
                n("top_surface_jerk", "Bovenvlak", "Top surface", "mm/s"),
                n("initial_layer_jerk", "Eerste laag", "First layer", "mm/s"),
                n("travel_jerk", "Verplaatsen", "Travel", "mm/s"),
            ],
        },
    ],
};

const support: SlicerSettingTab = {
    id: "support",
    nl: "Ondersteuning",
    en: "Support",
    groups: [
        {
            nl: "Ondersteuning",
            en: "Support",
            settings: [
                t("enable_support", "Ondersteuning aan", "Enable support"),
                c("support_type", "Soort", "Type", [
                    ["normal(auto)", "Normaal (automatisch)", "Normal (auto)"],
                    ["tree(auto)", "Boom (automatisch)", "Tree (auto)"],
                    ["normal(manual)", "Normaal (alleen waar aangegeven)", "Normal (manual)"],
                    ["tree(manual)", "Boom (alleen waar aangegeven)", "Tree (manual)"],
                ]),
                c("support_style", "Stijl", "Style", [
                    ["default", "Standaard", "Default"],
                    ["grid", "Raster", "Grid"],
                    ["snug", "Strak", "Snug"],
                    ["tree_slim", "Boom slank", "Tree slim"],
                    ["tree_strong", "Boom sterk", "Tree strong"],
                    ["tree_hybrid", "Boom hybride", "Tree hybrid"],
                    ["organic", "Organisch", "Organic"],
                ]),
                n("support_threshold_angle", "Drempelhoek", "Threshold angle", "°"),
                t("support_on_build_plate_only", "Alleen vanaf het bed", "On build plate only"),
                t(
                    "support_critical_regions_only",
                    "Alleen kritieke plekken",
                    "Support critical regions only",
                ),
                t("support_remove_small_overhang", "Kleine overhang overslaan", "Remove small overhangs"),
            ],
        },
        {
            nl: "Vloer (raft)",
            en: "Raft",
            settings: [
                n("raft_layers", "Raftlagen", "Raft layers"),
                n("raft_contact_distance", "Afstand raft tot onderdeel", "Raft contact Z distance", "mm"),
                n("raft_expansion", "Raft breder dan onderdeel", "Raft expansion", "mm"),
            ],
        },
        {
            nl: "Vorm en afstand",
            en: "Shape and distance",
            settings: [
                n("support_top_z_distance", "Afstand boven", "Top Z distance", "mm"),
                n("support_bottom_z_distance", "Afstand onder", "Bottom Z distance", "mm"),
                np("support_object_xy_distance", "Afstand opzij", "Support/object XY distance", "mm"),
                c("support_base_pattern", "Patroon", "Base pattern", [
                    ["default", "Standaard", "Default"],
                    ["rectilinear", "Lijnen", "Rectilinear"],
                    ["rectilinear-grid", "Lijnenraster", "Rectilinear grid"],
                    ["honeycomb", "Honingraat", "Honeycomb"],
                    ["lightning", "Bliksem", "Lightning"],
                    ["hollow", "Hol", "Hollow"],
                ]),
                n("support_base_pattern_spacing", "Afstand tussen lijnen", "Base pattern spacing", "mm"),
                n("support_angle", "Patroonhoek", "Pattern angle", "°"),
                n("support_interface_top_layers", "Tussenlagen boven", "Top interface layers"),
                n("support_interface_bottom_layers", "Tussenlagen onder", "Bottom interface layers"),
                c("support_interface_pattern", "Patroon tussenlaag", "Interface pattern", [
                    ["auto", "Automatisch", "Default"],
                    ["rectilinear", "Lijnen", "Rectilinear"],
                    ["concentric", "Concentrisch", "Concentric"],
                    ["rectilinear_interlaced", "Lijnen kruislings", "Rectilinear interlaced"],
                    ["grid", "Raster", "Grid"],
                ]),
                n("support_interface_spacing", "Lijnafstand tussenlaag boven", "Top interface spacing", "mm"),
                n("support_expansion", "Ondersteuning breder", "Normal support expansion", "mm"),
                t("bridge_no_support", "Bruggen niet ondersteunen", "Don't support bridges"),
                t("independent_support_layer_height", "Eigen laaghoogte", "Independent support layer height"),
            ],
        },
        {
            nl: "Boomondersteuning",
            en: "Tree support",
            settings: [
                n("tree_support_branch_angle", "Takhoek", "Branch angle", "°"),
                n("tree_support_branch_distance", "Takafstand", "Branch distance", "mm"),
                n("tree_support_branch_diameter", "Takdiameter", "Branch diameter", "mm"),
                n("tree_support_wall_count", "Wanden van de boom", "Support wall loops"),
                t("tree_support_auto_brim", "Automatische brim onder de boom", "Tree support auto brim"),
                n("tree_support_brim_width", "Brim onder de boom", "Tree support brim width", "mm"),
            ],
        },
    ],
};

const others: SlicerSettingTab = {
    id: "others",
    nl: "Overig",
    en: "Others",
    groups: [
        {
            nl: "Skirt",
            en: "Skirt",
            settings: [
                n("skirt_loops", "Skirtlussen", "Skirt loops"),
                n("skirt_height", "Hoogte skirt (lagen)", "Skirt height"),
                n("skirt_distance", "Afstand skirt", "Skirt distance", "mm"),
                c("draft_shield", "Tochtscherm", "Draft shield", [
                    ["disabled", "Uit", "Disabled"],
                    ["enabled", "Aan", "Enabled"],
                ]),
            ],
        },
        {
            nl: "Brim",
            en: "Brim",
            settings: [
                c("brim_type", "Soort brim", "Brim type", [
                    ["auto_brim", "Automatisch", "Auto"],
                    ["no_brim", "Geen", "No brim"],
                    ["outer_only", "Alleen buiten", "Outer brim only"],
                    ["inner_only", "Alleen binnen", "Inner brim only"],
                    ["outer_and_inner", "Buiten en binnen", "Outer and inner brim"],
                    ["brim_ears", "Muizenoren", "Mouse ear"],
                ]),
                n("brim_width", "Breedte brim", "Brim width", "mm"),
                n("brim_object_gap", "Kier tussen brim en onderdeel", "Brim-object gap", "mm"),
            ],
        },
        {
            nl: "Bijzondere standen",
            en: "Special modes",
            settings: [
                c("print_sequence", "Volgorde", "Print sequence", [
                    ["by layer", "Per laag", "By layer"],
                    ["by object", "Per onderdeel", "By object"],
                ]),
                c("slicing_mode", "Slicemodus", "Slicing mode", [
                    ["regular", "Normaal", "Regular"],
                    ["even_odd", "Even-oneven", "Even-odd"],
                    ["close_holes", "Gaten sluiten", "Close holes"],
                ]),
                t("spiral_mode", "Vaasmodus", "Spiral vase"),
                t("spiral_mode_smooth", "Vaasmodus vloeiend", "Smooth spiral"),
                c("fuzzy_skin", "Ruwe huid", "Fuzzy skin", [
                    ["none", "Uit", "None"],
                    ["external", "Buitenwand", "Contour"],
                    ["all", "Buitenwand en gaten", "Contour and hole"],
                    ["allwalls", "Alle wanden", "All walls"],
                ]),
                n("fuzzy_skin_thickness", "Dikte ruwe huid", "Fuzzy skin thickness", "mm"),
                n("fuzzy_skin_point_distance", "Puntafstand ruwe huid", "Fuzzy skin point distance", "mm"),
                c("timelapse_type", "Timelapse", "Timelapse", [
                    ["0", "Gewoon", "Traditional"],
                    ["1", "Vloeiend", "Smooth"],
                ]),
            ],
        },
        {
            nl: "G-code",
            en: "G-code output",
            settings: [
                t(
                    "reduce_infill_retraction",
                    "Minder terugtrekken in de vulling",
                    "Reduce infill retraction",
                ),
                t("gcode_label_objects", "Onderdelen benoemen", "Label objects"),
                t("exclude_object", "Onderdeel overslaan mogelijk", "Exclude objects"),
                t("gcode_comments", "Uitleg in de G-code", "Verbose G-code"),
            ],
        },
    ],
};

const filamentTab: SlicerSettingTab = {
    id: "filament",
    nl: "Filament",
    en: "Filament",
    groups: [
        {
            nl: "Temperatuur",
            en: "Temperature",
            settings: [
                filament(
                    n("nozzle_temperature_initial_layer", "Nozzle eerste laag", "Nozzle, first layer", "°C"),
                ),
                filament(n("nozzle_temperature", "Nozzle overige lagen", "Nozzle, other layers", "°C")),
                filament(n("hot_plate_temp_initial_layer", "Bed eerste laag", "Bed, first layer", "°C"), [
                    "cool_plate_temp_initial_layer",
                    "eng_plate_temp_initial_layer",
                    "textured_plate_temp_initial_layer",
                ]),
                filament(n("hot_plate_temp", "Bed overige lagen", "Bed, other layers", "°C"), [
                    "cool_plate_temp",
                    "eng_plate_temp",
                    "textured_plate_temp",
                ]),
                filament(n("chamber_temperature", "Kamertemperatuur", "Chamber temperature", "°C")),
            ],
        },
        {
            nl: "Doorvoer",
            en: "Flow",
            settings: [
                filament(n("filament_flow_ratio", "Doorvoerfactor", "Flow ratio")),
                filament(
                    n(
                        "filament_max_volumetric_speed",
                        "Maximale volumestroom",
                        "Max volumetric speed",
                        "mm³/s",
                    ),
                ),
                filament(t("enable_pressure_advance", "Pressure advance aan", "Enable pressure advance")),
                filament(n("pressure_advance", "Pressure advance", "Pressure advance")),
            ],
        },
        {
            nl: "Koeling",
            en: "Cooling",
            settings: [
                filament(
                    n(
                        "close_fan_the_first_x_layers",
                        "Ventilator uit, eerste lagen",
                        "No cooling for the first",
                    ),
                ),
                filament(n("fan_min_speed", "Ventilator minimaal", "Fan min speed", "%")),
                filament(n("fan_max_speed", "Ventilator maximaal", "Fan max speed", "%")),
                filament(n("overhang_fan_speed", "Ventilator bij overhang", "Overhang fan speed", "%")),
                filament(n("additional_cooling_fan_speed", "Hulpventilator", "Auxiliary fan speed", "%")),
                filament(
                    t(
                        "slow_down_for_layer_cooling",
                        "Langzamer voor koeling",
                        "Slow printing down for cooling",
                    ),
                ),
                filament(n("slow_down_layer_time", "Minimale laagtijd", "Layer time", "s")),
                filament(n("slow_down_min_speed", "Laagste snelheid", "Min print speed", "mm/s")),
            ],
        },
        {
            nl: "Terugtrekken",
            en: "Retraction",
            settings: [
                filament(n("filament_retraction_length", "Lengte", "Length", "mm")),
                filament(n("filament_retraction_speed", "Snelheid", "Retraction speed", "mm/s")),
                filament(n("filament_z_hop", "Z-hop", "Z-hop height", "mm")),
            ],
        },
        {
            nl: "Materiaal",
            en: "Material",
            settings: [
                filament(n("filament_density", "Dichtheid", "Density", "g/cm³")),
                filament(n("filament_cost", "Prijs", "Price", "€/kg")),
                filament(pc("filament_shrink", "Krimp (100% = geen)", "Shrinkage")),
            ],
        },
    ],
};

const FILAMENT_SLOT = "Vak (0 = standaard)";

/** Which filament prints what, the prime tower and the colour change: OrcaSlicer's "Multimaterial". */
const multi: SlicerSettingTab = {
    id: "multi",
    nl: "Multimateriaal",
    en: "Multimaterial",
    groups: [
        {
            nl: "Afveegtoren",
            en: "Prime tower",
            settings: [
                t("enable_prime_tower", "Afveegtoren", "Enable prime tower"),
                n("prime_tower_width", "Breedte toren", "Width", "mm"),
                n("prime_volume", "Afveegvolume", "Prime volume", "mm³"),
                n("prime_tower_brim_width", "Brim van de toren", "Brim width", "mm"),
                n("wipe_tower_rotation_angle", "Toren draaien", "Wipe tower rotation angle", "°"),
                n("wipe_tower_cone_angle", "Kegelhoek van de toren", "Stabilization cone apex angle", "°"),
                pc("wipe_tower_extra_spacing", "Lijnafstand in de toren", "Wipe tower purge lines spacing"),
                n("wipe_tower_bridging", "Grootste brug in de toren", "Maximal bridging distance", "mm"),
                t("wipe_tower_no_sparse_layers", "Lagen zonder wissel overslaan", "No sparse layers"),
                t(
                    "single_extruder_multi_material_priming",
                    "Alle kleuren vooraf spoelen",
                    "Prime all printing extruders",
                ),
            ],
        },
        {
            nl: "Spoelen bij een kleurwissel",
            en: "Flush options",
            settings: [
                t("flush_into_infill", "Spoelen in de vulling", "Flush into objects' infill"),
                t("flush_into_objects", "Spoelen in het onderdeel", "Flush into this object"),
                t("flush_into_support", "Spoelen in de ondersteuning", "Flush into objects' support"),
            ],
        },
        {
            nl: "Welk vak print wat",
            en: "Filament for features",
            settings: [
                n("wall_filament", "Wanden", "Walls", FILAMENT_SLOT),
                n("sparse_infill_filament", "Vulling", "Infill", FILAMENT_SLOT),
                n("solid_infill_filament", "Dichte lagen", "Solid infill", FILAMENT_SLOT),
                n("support_filament", "Ondersteuning", "Support/raft base", FILAMENT_SLOT),
                n(
                    "support_interface_filament",
                    "Raaklaag ondersteuning",
                    "Support/raft interface",
                    FILAMENT_SLOT,
                ),
            ],
        },
        {
            nl: "Overgang tussen kleuren",
            en: "Advanced",
            settings: [
                t("ooze_prevention", "Druipen tegengaan", "Ooze prevention"),
                n("standby_temperature_delta", "Temperatuur in rust", "Temperature variation", "°C"),
                t("interface_shells", "Wand tussen materialen", "Interface shells"),
                n(
                    "mmu_segmented_region_max_width",
                    "Grootste breedte van een kleurvlak",
                    "Maximum width of a segmented region",
                    "mm",
                ),
                n(
                    "mmu_segmented_region_interlocking_depth",
                    "Diepte waarmee kleuren in elkaar grijpen",
                    "Interlocking depth of a segmented region",
                    "mm",
                ),
            ],
        },
        {
            nl: "Filament wisselen",
            en: "Filament change",
            settings: [
                filament(
                    n(
                        "filament_minimal_purge_on_wipe_tower",
                        "Minimaal spoelen op de toren",
                        "Minimal purge on wipe tower",
                        "mm³",
                    ),
                ),
                filament(
                    n("filament_loading_speed_start", "Laden, begin", "Loading speed at the start", "mm/s"),
                ),
                filament(n("filament_loading_speed", "Laden", "Loading speed", "mm/s")),
                filament(
                    n(
                        "filament_unloading_speed_start",
                        "Uitladen, begin",
                        "Unloading speed at the start",
                        "mm/s",
                    ),
                ),
                filament(n("filament_unloading_speed", "Uitladen", "Unloading speed", "mm/s")),
                filament(n("filament_toolchange_delay", "Wachten na uitladen", "Delay after unloading", "s")),
                filament(n("filament_cooling_moves", "Koelslagen", "Number of cooling moves")),
                filament(
                    n(
                        "filament_cooling_initial_speed",
                        "Eerste koelslag",
                        "Speed of the first cooling move",
                        "mm/s",
                    ),
                ),
                filament(
                    n(
                        "filament_cooling_final_speed",
                        "Laatste koelslag",
                        "Speed of the last cooling move",
                        "mm/s",
                    ),
                ),
                filament(
                    t("filament_multitool_ramming", "Aanstampen bij wissel", "Enable ramming for multitool"),
                ),
                filament(
                    n(
                        "filament_multitool_ramming_volume",
                        "Volume aanstampen",
                        "Multitool ramming volume",
                        "mm³",
                    ),
                ),
                filament(
                    n(
                        "filament_multitool_ramming_flow",
                        "Stroom aanstampen",
                        "Multitool ramming flow",
                        "mm³/s",
                    ),
                ),
                filament(n("filament_stamping_distance", "Stempelafstand", "Stamping distance", "mm")),
                filament(
                    n("filament_stamping_loading_speed", "Stempelsnelheid", "Stamping loading speed", "mm/s"),
                ),
                filament(
                    t(
                        "filament_long_retractions_when_cut",
                        "Lang terugtrekken bij snijden",
                        "Long retraction when cut",
                    ),
                ),
                filament(
                    n(
                        "filament_retraction_distances_when_cut",
                        "Afstand terugtrekken bij snijden",
                        "Retraction distance when cut",
                        "mm",
                    ),
                ),
            ],
        },
    ],
};

quality.groups.push(
    {
        nl: "Schuine naad (scarf)",
        en: "Scarf joint seam",
        settings: [
            t("seam_slope_entire_loop", "Over de hele omloop", "Scarf around entire wall"),
            t("seam_slope_inner_walls", "Ook op binnenwanden", "Scarf joint for inner walls"),
            n("seam_slope_start_height", "Beginhoogte", "Scarf start height", "mm"),
            n("seam_slope_min_length", "Lengte", "Scarf length", "mm"),
            n("seam_slope_steps", "Stappen", "Scarf steps"),
            n("scarf_angle_threshold", "Alleen bij hoeken boven", "Conditional angle threshold", "°"),
            pc("scarf_overhang_threshold", "Alleen bij overhang onder", "Conditional overhang threshold"),
            np("scarf_joint_speed", "Snelheid", "Scarf joint speed", "mm/s"),
            n("scarf_joint_flow_ratio", "Doorvoerfactor", "Scarf joint flow ratio"),
        ],
    },
    {
        nl: "Wandopbouw (Arachne)",
        en: "Wall generator",
        settings: [
            n("wall_transition_angle", "Hoek van de overgang", "Wall transitioning threshold angle", "°"),
            pc(
                "wall_transition_filter_deviation",
                "Filter op de overgang",
                "Wall transitioning filter margin",
            ),
            pc("wall_transition_length", "Lengte van de overgang", "Wall transition length"),
            n("wall_distribution_count", "Wanden om over te verdelen", "Wall distribution count"),
            pc("min_bead_width", "Smalste wand", "Minimum wall width"),
            pc("initial_layer_min_bead_width", "Smalste wand eerste laag", "First layer minimum wall width"),
            pc("min_feature_size", "Kleinste detail", "Minimum feature size"),
            n("min_length_factor", "Kleinste wandlengte (factor)", "Minimum wall length"),
        ],
    },
    {
        nl: "Overhang en gaten",
        en: "Overhangs and holes",
        settings: [
            t("extra_perimeters_on_overhangs", "Extra wanden bij overhang", "Extra perimeters on overhangs"),
            t("overhang_reverse", "Om en om van richting bij overhang", "Reverse on even"),
            t(
                "overhang_reverse_internal_only",
                "Alleen binnenwanden omkeren",
                "Reverse only internal perimeters",
            ),
            np("overhang_reverse_threshold", "Omkeren vanaf overhang", "Reverse threshold", "mm"),
            n("make_overhang_printable_angle", "Overhang printbaar maken tot", "Maximum angle", "°"),
            n("make_overhang_printable_hole_size", "Gaten printbaar maken tot", "Hole area", "mm²"),
            n("hole_to_polyhole_threshold", "Veelhoekgat: drempel", "Polyhole detection margin", "mm"),
            t("hole_to_polyhole_twisted", "Veelhoekgat: gedraaid", "Polyhole twist"),
            c("counterbore_hole_bridging", "Brug over verzonken gat", "Bridge counterbore holes", [
                ["none", "Uit", "None"],
                ["partiallybridge", "Deels overbruggen", "Partially bridged"],
                ["sacrificiallayer", "Opofferlaag", "Sacrificial layer"],
            ]),
            c(
                "dont_filter_internal_bridges",
                "Interne bruggen filteren",
                "Filter out small internal bridges",
                [
                    ["disabled", "Filteren", "Filter"],
                    ["limited", "Beperkt filteren", "Limited filtering"],
                    ["nofilter", "Niet filteren", "No filtering"],
                ],
            ),
        ],
    },
    {
        nl: "Wanden: volgorde en bovenlaag",
        en: "Wall order and top surface",
        settings: [
            c("wall_infill_order", "Volgorde wanden en vulling", "Order of walls and infill", [
                ["inner wall/outer wall/infill", "Binnen / buiten / vulling", "Inner/outer/infill"],
                ["outer wall/inner wall/infill", "Buiten / binnen / vulling", "Outer/inner/infill"],
                ["infill/inner wall/outer wall", "Vulling / binnen / buiten", "Infill/inner/outer"],
                ["infill/outer wall/inner wall", "Vulling / buiten / binnen", "Infill/outer/inner"],
                [
                    "inner-outer-inner wall/infill",
                    "Binnen / buiten / binnen / vulling",
                    "Inner/outer/inner/infill",
                ],
            ]),
            c("print_order", "Volgorde binnen een laag", "Intra-layer order", [
                ["default", "Standaard", "Default"],
                ["as_obj_list", "Zoals de onderdelenlijst", "As object list"],
            ]),
            np("min_width_top_surface", "Smalste bovenvlak", "Minimum width of top surface", "mm"),
            t("ironing_support_layer", "Raaklaag ondersteuning strijken", "Ironing support interface"),
            n(
                "max_travel_detour_distance",
                "Grootste omweg om wanden te mijden",
                "Avoid crossing wall, max detour",
                "mm",
            ),
        ],
    },
);

strength.groups.push({
    nl: "Geavanceerd",
    en: "Advanced",
    settings: [
        t(
            "small_area_infill_flow_compensation",
            "Doorvoer bijstellen in kleine vlakken",
            "Small area flow compensation",
        ),
    ],
});

speed.groups.push({
    nl: "Volumestroom en begrenzing",
    en: "Flow and limits",
    settings: [
        n(
            "max_volumetric_extrusion_rate_slope",
            "Volumestroom gelijkmatig opbouwen",
            "Extrusion rate smoothing",
            "mm³/s²",
        ),
        n(
            "max_volumetric_extrusion_rate_slope_segment_length",
            "Stuklengte bij opbouwen",
            "Smoothing segment length",
            "mm",
        ),
        t(
            "acceleration_limit_mess_enable",
            "Versnelling begrenzen naar gewicht",
            "Limit acceleration by mass",
        ),
        t("speed_limit_to_height_enable", "Snelheid begrenzen naar hoogte", "Limit speed by height"),
    ],
});

support.groups.push(
    {
        nl: "Meer voor ondersteuning",
        en: "More support options",
        settings: [
            n(
                "enforce_support_layers",
                "Altijd ondersteunen, eerste lagen",
                "Enforce support for the first",
                "lagen",
            ),
            n("minimum_support_area", "Kleinste vlak dat steun krijgt", "Minimum support area", "mm²"),
            n("max_bridge_length", "Grootste brug zonder steun", "Max bridge length", "mm"),
            n(
                "support_bottom_interface_spacing",
                "Lijnafstand onderste raaklaag",
                "Bottom interface spacing",
                "mm",
            ),
            t("support_interface_loop_pattern", "Raaklaag in lussen", "Interface use loop pattern"),
            t(
                "support_interface_not_for_body",
                "Raakmateriaal niet voor de steun zelf",
                "Avoid interface filament for base",
            ),
            c("support_xy_overrides_z", "Wat gaat voor", "Support/object first layer gap priority", [
                ["xy_overrides_z", "Afstand opzij gaat voor", "XY overrides Z"],
                ["z_overrides_xy", "Afstand boven gaat voor", "Z overrides XY"],
            ]),
            pc("raft_first_layer_density", "Dichtheid eerste vloerlaag", "Raft first layer density"),
            n(
                "raft_first_layer_expansion",
                "Eerste vloerlaag uitbreiden",
                "Raft first layer expansion",
                "mm",
            ),
        ],
    },
    {
        nl: "Meer voor boomondersteuning",
        en: "More tree support options",
        settings: [
            n("tree_support_tip_diameter", "Diameter van de punt", "Tip diameter", "mm"),
            n("tree_support_branch_diameter_organic", "Takdiameter (organisch)", "Branch diameter", "mm"),
            n("tree_support_branch_diameter_angle", "Tak wordt dikker met", "Branch diameter angle", "°"),
            n(
                "tree_support_branch_diameter_double_wall",
                "Dubbele wand vanaf takdiameter",
                "Branch diameter with double walls",
                "mm",
            ),
            n("tree_support_branch_angle_organic", "Takhoek (organisch)", "Branch angle", "°"),
            n("tree_support_angle_slow", "Voorkeurshoek van de tak", "Preferred branch angle", "°"),
            n("tree_support_branch_distance_organic", "Takafstand (organisch)", "Branch distance", "mm"),
            pc("tree_support_top_rate", "Dichtheid bovenaan", "Branch density"),
            t("tree_support_adaptive_layer_height", "Laaghoogte aanpassen", "Adaptive layer height"),
        ],
    },
);

others.groups.push({
    nl: "Meer",
    en: "More",
    settings: [
        n("brim_ears_detection_length", "Muizenoren: zoeklengte", "Brim ear detection radius", "mm"),
        n("brim_ears_max_angle", "Muizenoren: grootste hoek", "Brim ear max angle", "°"),
        t("fuzzy_skin_first_layer", "Ruwe huid ook op de eerste laag", "Apply fuzzy skin to first layer"),
        np("spiral_mode_max_xy_smoothing", "Vaasmodus: gladstrijken opzij", "Max XY smoothing", "mm"),
        t("gcode_add_line_number", "Regelnummers in de G-code", "Add line number"),
    ],
});

filamentTab.groups.push(
    {
        nl: "Koeling, meer",
        en: "More cooling",
        settings: [
            filament(
                n(
                    "fan_cooling_layer_time",
                    "Ventilator op vol onder laagtijd",
                    "Fan max speed layer time",
                    "s",
                ),
            ),
            filament(n("full_fan_speed_layer", "Vol vermogen vanaf laag", "Full fan speed at layer")),
            filament(
                c("overhang_fan_threshold", "Overhangkoeling vanaf", "Cooling overhang threshold", [
                    ["0%", "0%", "0%"],
                    ["10%", "10%", "10%"],
                    ["25%", "25%", "25%"],
                    ["50%", "50%", "50%"],
                    ["75%", "75%", "75%"],
                    ["95%", "95%", "95%"],
                ]),
            ),
            filament(
                t(
                    "enable_overhang_bridge_fan",
                    "Extra koelen bij overhang en brug",
                    "Force cooling for overhangs and bridges",
                ),
            ),
            filament(
                n(
                    "support_material_interface_fan_speed",
                    "Ventilator bij raaklaag (-1 = uit)",
                    "Support interface fan speed",
                    "%",
                ),
            ),
            filament(
                t("reduce_fan_stop_start_freq", "Ventilator minder vaak aan en uit", "Keep fan always on"),
            ),
            filament(
                t("dont_slow_down_outer_wall", "Buitenwand niet vertragen", "Don't slow down outer walls"),
            ),
            filament(t("activate_air_filtration", "Afzuiging aan", "Activate air filtration")),
            filament(
                n(
                    "during_print_exhaust_fan_speed",
                    "Afzuiging tijdens printen",
                    "Exhaust fan during print",
                    "%",
                ),
            ),
            filament(
                n("complete_print_exhaust_fan_speed", "Afzuiging na printen", "Exhaust fan after print", "%"),
            ),
        ],
    },
    {
        nl: "Kamer en temperatuurgrenzen",
        en: "Chamber and temperature range",
        settings: [
            filament(
                t(
                    "activate_chamber_temp_control",
                    "Kamertemperatuur regelen",
                    "Activate temperature control",
                ),
            ),
            filament(
                n(
                    "nozzle_temperature_range_low",
                    "Nozzle laagst aanbevolen",
                    "Recommended nozzle temperature, min",
                    "°C",
                ),
            ),
            filament(
                n(
                    "nozzle_temperature_range_high",
                    "Nozzle hoogst aanbevolen",
                    "Recommended nozzle temperature, max",
                    "°C",
                ),
            ),
            filament(n("temperature_vitrification", "Verwekingstemperatuur", "Softening temperature", "°C")),
            filament(n("idle_temperature", "Temperatuur in rust", "Idle temperature", "°C")),
        ],
    },
    {
        nl: "Terugtrekken, meer",
        en: "More retraction",
        settings: [
            filament(n("filament_deretraction_speed", "Snelheid terugvoeren", "Deretraction speed", "mm/s")),
            filament(
                n("filament_retract_restart_extra", "Extra terugvoeren", "Extra length on restart", "mm"),
            ),
            filament(
                n(
                    "filament_retraction_minimum_travel",
                    "Alleen bij verplaatsen boven",
                    "Travel distance threshold",
                    "mm",
                ),
            ),
            filament(
                t(
                    "filament_retract_when_changing_layer",
                    "Terugtrekken bij laagwissel",
                    "Retract on layer change",
                ),
            ),
            filament(t("filament_wipe", "Afvegen bij terugtrekken", "Wipe while retracting")),
            filament(n("filament_wipe_distance", "Afveegafstand", "Wipe distance", "mm")),
            filament(
                pc("filament_retract_before_wipe", "Terugtrekken vóór afvegen", "Retract amount before wipe"),
            ),
            filament(n("filament_retract_lift_above", "Z-hop alleen boven", "Z-hop lower boundary", "mm")),
            filament(n("filament_retract_lift_below", "Z-hop alleen onder", "Z-hop upper boundary", "mm")),
        ],
    },
    {
        nl: "Materiaal, meer",
        en: "More material",
        settings: [
            filament(n("filament_diameter", "Diameter", "Diameter", "mm")),
            filament(
                pc("filament_shrinkage_compensation_z", "Krimp in de hoogte (100% = geen)", "Shrinkage (Z)"),
            ),
            filament(t("filament_soluble", "Oplosbaar materiaal", "Soluble material")),
            filament(t("filament_is_support", "Steunmateriaal", "Support material")),
        ],
    },
);

const printer = (setting: SlicerSetting): SlicerSetting => ({ ...setting, profile: "printer" });

/**
 * The printer's own settings. Deliberately a short list: the bed size, the nozzle and anything
 * that holds G-code stay as the profile has them (src-tauri/src/slicer.rs keeps the same list).
 */
const printerTab: SlicerSettingTab = {
    id: "printer",
    nl: "Printer",
    en: "Printer",
    groups: [
        {
            nl: "Terugtrekken",
            en: "Retraction",
            settings: [
                n("retraction_length", "Lengte", "Length", "mm"),
                n("retraction_speed", "Snelheid terugtrekken", "Retraction speed", "mm/s"),
                n("deretraction_speed", "Snelheid terugduwen", "Deretraction speed", "mm/s"),
                n("retract_restart_extra", "Extra lengte bij hervatten", "Extra length on restart", "mm"),
                n(
                    "retraction_minimum_travel",
                    "Alleen bij verplaatsing langer dan",
                    "Travel threshold",
                    "mm",
                ),
                t("retract_when_changing_layer", "Terugtrekken bij laagwissel", "Retract on layer change"),
                t("wipe", "Vegen tijdens terugtrekken", "Wipe while retracting"),
                n("wipe_distance", "Veegafstand", "Wipe distance", "mm"),
                n("retract_before_wipe", "Terugtrekken vóór het vegen", "Retract before wipe", "%"),
                n(
                    "retract_length_toolchange",
                    "Lengte bij filamentwissel",
                    "Length on filament change",
                    "mm",
                ),
                n(
                    "retract_restart_extra_toolchange",
                    "Extra lengte na filamentwissel",
                    "Extra length after filament change",
                    "mm",
                ),
            ].map(printer),
        },
        {
            nl: "Z-hop (optillen)",
            en: "Z-hop",
            settings: [
                n("z_hop", "Hoogte", "Height", "mm"),
                c("z_hop_types", "Soort", "Type", [
                    ["Auto Lift", "Automatisch", "Auto"],
                    ["Normal Lift", "Recht omhoog", "Normal"],
                    ["Slope Lift", "Schuin", "Slope"],
                    ["Spiral Lift", "Spiraal", "Spiral"],
                ]),
                c("retract_lift_enforce", "Optillen boven", "Lift on", [
                    ["All Surfaces", "Alle vlakken", "All surfaces"],
                    ["Top Only", "Alleen bovenvlakken", "Top only"],
                    ["Bottom Only", "Alleen ondervlakken", "Bottom only"],
                    ["Top and Bottom", "Boven- en ondervlakken", "Top and bottom"],
                ]),
                n("retract_lift_above", "Alleen boven hoogte", "Only above Z", "mm"),
                n("retract_lift_below", "Alleen onder hoogte", "Only below Z", "mm"),
            ].map(printer),
        },
        {
            nl: "Laaghoogte",
            en: "Layer height",
            settings: [
                n("min_layer_height", "Kleinste laaghoogte", "Min layer height", "mm"),
                n("max_layer_height", "Grootste laaghoogte", "Max layer height", "mm"),
            ].map(printer),
        },
        {
            nl: "Koeling",
            en: "Cooling",
            settings: [
                t("auxiliary_fan", "Zijventilator aanwezig", "Auxiliary fan"),
                n("fan_speedup_time", "Ventilator eerder starten", "Fan speed-up time", "s"),
                t("fan_speedup_overhangs", "Alleen eerder starten bij overhang", "Only for overhangs"),
                n("fan_kickstart", "Aanloopstoot ventilator", "Fan kick-start time", "s"),
            ].map(printer),
        },
        {
            nl: "Grenzen: snelheid",
            en: "Limits: speed",
            settings: [
                n("machine_max_speed_x", "Hoogste snelheid X", "Max speed X", "mm/s"),
                n("machine_max_speed_y", "Hoogste snelheid Y", "Max speed Y", "mm/s"),
                n("machine_max_speed_z", "Hoogste snelheid Z", "Max speed Z", "mm/s"),
                n("machine_max_speed_e", "Hoogste snelheid extruder", "Max speed E", "mm/s"),
            ].map(printer),
        },
        {
            nl: "Grenzen: versnelling",
            en: "Limits: acceleration",
            settings: [
                n("machine_max_acceleration_x", "Hoogste versnelling X", "Max acceleration X", "mm/s²"),
                n("machine_max_acceleration_y", "Hoogste versnelling Y", "Max acceleration Y", "mm/s²"),
                n("machine_max_acceleration_z", "Hoogste versnelling Z", "Max acceleration Z", "mm/s²"),
                n(
                    "machine_max_acceleration_e",
                    "Hoogste versnelling extruder",
                    "Max acceleration E",
                    "mm/s²",
                ),
                n(
                    "machine_max_acceleration_extruding",
                    "Hoogste versnelling bij printen",
                    "Max acceleration extruding",
                    "mm/s²",
                ),
                n(
                    "machine_max_acceleration_retracting",
                    "Hoogste versnelling bij terugtrekken",
                    "Max acceleration retracting",
                    "mm/s²",
                ),
                n(
                    "machine_max_acceleration_travel",
                    "Hoogste versnelling bij verplaatsen",
                    "Max acceleration travel",
                    "mm/s²",
                ),
            ].map(printer),
        },
        {
            nl: "Grenzen: ruk (jerk)",
            en: "Limits: jerk",
            settings: [
                n("machine_max_jerk_x", "Hoogste ruk X", "Max jerk X", "mm/s"),
                n("machine_max_jerk_y", "Hoogste ruk Y", "Max jerk Y", "mm/s"),
                n("machine_max_jerk_z", "Hoogste ruk Z", "Max jerk Z", "mm/s"),
                n("machine_max_jerk_e", "Hoogste ruk extruder", "Max jerk E", "mm/s"),
            ].map(printer),
        },
        {
            nl: "Vrije ruimte (onderdelen na elkaar printen)",
            en: "Clearance (printing by object)",
            settings: [
                n("extruder_clearance_radius", "Straal rond de spuitmond", "Radius around the nozzle", "mm"),
                n("extruder_clearance_height_to_rod", "Hoogte tot de stang", "Height to rod", "mm"),
                n("extruder_clearance_height_to_lid", "Hoogte tot de kap", "Height to lid", "mm"),
            ].map(printer),
        },
    ],
};

/** Every printer key an override may change; the Rust side holds the same list. */
export const PRINTER_OVERRIDE_KEYS: readonly string[] = printerTab.groups.flatMap((group) =>
    group.settings.map((setting) => setting.key),
);

/** The tabs in the order OrcaSlicer shows them, with the filament's and the printer's settings last. */
export const SLICER_SETTING_TABS: readonly SlicerSettingTab[] = [
    quality,
    strength,
    speed,
    support,
    multi,
    others,
    filamentTab,
    printerTab,
];

/** Every setting the window offers, in tab order. */
export function allSlicerSettings(): SlicerSetting[] {
    return SLICER_SETTING_TABS.flatMap((tab) => tab.groups.flatMap((group) => group.settings));
}

const NUMBER = /^-?\d+(\.\d+)?$/;
const PERCENT = /^-?\d+(\.\d+)?%$/;

/**
 * What was typed, as OrcaSlicer wants it written, or undefined when it is not a value of this
 * kind. A percentage may be typed without its sign; a comma is read as a decimal point.
 */
export function normalizeSlicerValue(setting: SlicerSetting, typed: string): string | undefined {
    const text = typed.trim().replace(",", ".");
    switch (setting.kind) {
        case "number":
            return NUMBER.test(text) ? text : undefined;
        case "percent":
            if (PERCENT.test(text)) return text;
            return NUMBER.test(text) ? `${text}%` : undefined;
        case "numberOrPercent":
            return NUMBER.test(text) || PERCENT.test(text) ? text : undefined;
        case "toggle":
            return text === "1" || text === "0" ? text : undefined;
        case "choice":
            return setting.options?.some(([value]) => value === text) ? text : undefined;
    }
}

/** A profile's raw value (text, or a list with one entry per filament slot) as one text. */
export function profileValue(profile: Record<string, unknown> | undefined, key: string): string | undefined {
    const raw = profile?.[key];
    if (typeof raw === "string") return raw.trim();
    if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0].trim();
    return undefined;
}

/**
 * The overrides as the slicer takes them: only values that are valid for their setting, each
 * also written under the keys that share it. Anything else that was stored is dropped, so a
 * typo or an old key never reaches the slicer.
 */
export function slicerOverrides(
    stored: Record<string, string> | undefined,
    profile: SlicerProfile,
): Record<string, string> {
    const out: Record<string, string> = {};
    if (!stored) return out;
    for (const setting of allSlicerSettings()) {
        if (setting.profile !== profile) continue;
        const typed = stored[setting.key];
        if (typed === undefined) continue;
        const value = normalizeSlicerValue(setting, typed);
        if (value === undefined) continue;
        out[setting.key] = value;
        for (const other of setting.also ?? []) out[other] = value;
    }
    return out;
}
