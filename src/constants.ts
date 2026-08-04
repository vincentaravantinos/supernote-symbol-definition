export const LOG = '[SymbolDefinition]';

export const DEBUG = true;
export function dlog(...args: any[]): void {
  if (DEBUG) console.log(...args);
}

export const BUILD_TAG = 's1r8';

// Lasso-toolbar button (type 2). Also handles redefining an existing symbol
// (detected from selection content) — no separate rename button.
export const BTN_DEFINE_ID   = 201;
export const BTN_DEFINE_NAME = '(Re)Define Symbol';

// Sidebar buttons (type 1).
export const BTN_USE_ID   = 204;
export const BTN_USE_NAME = 'New Symbol Reference';
export const BTN_INSPECT_ID   = 205;
export const BTN_INSPECT_NAME = 'Find Orphans';

// Lasso-toolbar button (type 2), like BTN_DEFINE_ID — selection must include
// a symbol's ≝ marker (CR-002).
export const BTN_USAGES_ID   = 202;
export const BTN_USAGES_NAME = 'Find Usages';

// Lasso-toolbar button (type 2), like BTN_DEFINE_ID/BTN_USAGES_ID — selection
// must include a symbol's ≝ marker plus the ink meant to become its
// definition content (CR-025).
export const BTN_ASSIGN_ID   = 203;
export const BTN_ASSIGN_NAME = 'Assign Definition';

// SDK element type codes (from getElements / getLassoElements).
export const ELEMENT_TYPES = {
  STROKE:             0,
  TITLE:            100,
  PICTURE:          200,
  TEXT:             500,
  TEXT_DIGEST_QUOTE:501,
  TEXT_DIGEST_CREATE:502,
  LINK:             600,
  GEO:              700,
};

// ---- userData tag prefixes -----------------------------------------------
// SD_DEF:    + JSON({v,id,name})     → definition anchor stroke (first of def)
// SD_DEFM:   + <id>                  → other strokes of the same definition
// SD_REF:    + <id>:<refId>          → every stroke of one reference instance
// SD_REFLINK:+ <id>:<refId>          → the stroke link (underline) for one reference instance
// SD_DEFLINE:+ <id>                  → the purely-visual underline below a definition
// SD_DEFCONTENT:+ <id>               → a symbol's assigned definition content (CR-025), distinct from its own SD_DEF/SD_DEFM ink
// SD_TABLE:  + JSON({v,symbols:[…]}) → symbol-table text element (page 0)
// SD_HL:     + <page>                → transient highlight GEO; swept on next op
export const TAG_DEF      = 'SD_DEF:';
export const TAG_DEFM     = 'SD_DEFM:';
export const TAG_DEFMARK  = 'SD_DEFMARK:';
export const TAG_REF      = 'SD_REF:';
export const TAG_REFLINK  = 'SD_REFLINK:';
export const TAG_DEFLINE  = 'SD_DEFLINE:';
export const TAG_DEFCONTENT = 'SD_DEFCONTENT:';
export const TAG_TABLE    = 'SD_TABLE:';
export const TAG_HL       = 'SD_HL:';
export const TAG_WARN     = 'SD_WARN:';
export const TAG_REPORT   = 'SD_REPORT:'; // marks the orphan-report page's title element
export const TAG_USAGES_REPORT = 'SD_UREPORT:'; // marks the usages-report page's title element (CR-002) — distinct from TAG_REPORT so the two report pages can't be mistaken for each other

export const SCHEMA_V = 1;

// ≝ definition marker TEXT element — same proven sizing as collapse_expand icon.
// ≝ renders as "def" over a bar (clearer than ≜'s triangle); confirmed on-device.
export const DEFMARK_GLYPH     = '≝';
export const DEFMARK_FONT_SIZE = 40;
export const DEFMARK_SIZE      = 50; // px
export const DEFMARK_OFFSET_X  = 56; // px — extra horizontal gap from the definition's strokes (CR-029: roughly DEFMARK_SIZE's own width)

// Purely-visual underline below a definition (F-011) — no navigation, unlike
// a reference's stroke-link underline. Thinner/darker than the highlight
// frame so it reads as a text-style underline, not a highlight box.
export const DEFLINE_PEN_COLOR = 0x00; // black
export const DEFLINE_PEN_TYPE  = 10;   // fineliner (solid)
export const DEFLINE_PEN_WIDTH = 100; // SDK minimum for a GEO_polygon's penWidth
export const DEFLINE_PAD       = 30;   // px — vertical gap below the definition's strokes


// Transient highlight GEO styling (SD_HL outline on definition page).
export const HL_PEN_COLOR = 0xC9; // light grey
export const HL_PEN_TYPE  = 10;   // fineliner (solid)
export const HL_PEN_WIDTH = 300;

// Orphan-warning TEXT element styling (⚠ placed near orphaned references).
export const WARN_GLYPH     = '⚠';
export const WARN_FONT_SIZE = 40;
export const WARN_SIZE      = 55;

// Orphan-report page layout: grouped by symbol, one ink preview + one Link
// per orphaned reference per group, plus a page title. Groups are capped by
// vertical space (height budget), not a flat row count.
export const REPORT_TITLE_TEXT       = 'Orphaned References Report';
export const USAGES_REPORT_TITLE_TEXT = 'Symbol Usages Report';
export const REPORT_TITLE_FONT_SIZE  = 36;
export const REPORT_ROW_FONT_SIZE    = 28;
export const REPORT_MARGIN_LEFT      = 160; // px — clears the device's left-side toolbar
export const REPORT_MARGIN_RIGHT     = 60;  // px
export const REPORT_MARGIN_BOTTOM    = 40;  // px
export const REPORT_TITLE_HEIGHT     = 100; // px, reserved at top
export const REPORT_ROW_HEIGHT       = 70;  // px per entry
export const REPORT_PREVIEW_WIDTH    = 300; // px
export const REPORT_PREVIEW_HEIGHT   = 70;  // px — roughly one row's worth
export const REPORT_GROUP_GAP        = 20;  // px, extra space between groups
