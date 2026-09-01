export const LOG = '[TermDefinition]';

export const BUILD_TAG = 's1r8';

// Lasso-toolbar button (type 2). Also handles redefining an existing term
// (detected from selection content) — no separate rename button.
export const BTN_DEFINE_ID   = 201;
export const BTN_DEFINE_NAME = '(Re)Define Term';

// Sidebar buttons (type 1).
export const BTN_USE_ID   = 204;
export const BTN_USE_NAME = 'Insert Reference';
export const BTN_INSPECT_ID   = 205;
export const BTN_INSPECT_NAME = 'Find Orphans';
// CR-038: manually triggers the same full self-heal scan other operations
// only ever run opportunistically as a side effect.
export const BTN_REPAIR_ID   = 206;
export const BTN_REPAIR_NAME = 'Repair Terms';

// Lasso-toolbar button (type 2), like BTN_DEFINE_ID — selection must include
// a term's ≝ marker (CR-002).
export const BTN_USAGES_ID   = 202;
export const BTN_USAGES_NAME = 'Find Usages';

// Lasso-toolbar button (type 2), like BTN_DEFINE_ID/BTN_USAGES_ID — selection
// must include a term's ≝ marker plus the ink meant to become its
// definition (CR-025).
export const BTN_ASSIGN_ID   = 203;
export const BTN_ASSIGN_NAME = 'Assign Definition';

// Runtime permission names (Chauvet 3.29.43/2.26.40 Beta plugin
// permission system — CR-046). Every mutating operation needs both.
export const PERM_FILE_WRITE  = 'plugin.permission.FILE:WRITE';
export const PERM_FILE_DELETE = 'plugin.permission.FILE:DELETE';
export const PERM_FILE_READ   = 'plugin.permission.FILE:READ';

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
// TD_DEF:    + JSON({v,id,name})     → term anchor stroke (first of term ink)
// TD_DEFM:   + <id>                  → other strokes of the same term
// TD_REF:    + <id>:<refId>          → every stroke of one reference instance
// TD_REFLINK:+ <id>:<refId>          → the stroke link (underline) for one reference instance
// TD_DEFLINE:+ <id>                  → the purely-visual underline below a term
// TD_DEFCONTENT:+ <id>               → a term's assigned definition (CR-025), distinct from its own TD_DEF/TD_DEFM ink
// TD_TABLE:  + JSON({v,symbols:[…]}) → term-table text element (page 0)
// TD_HL:     + <page>                → transient highlight GEO; swept on next op
export const TAG_DEF      = 'TD_DEF:';
export const TAG_DEFM     = 'TD_DEFM:';
export const TAG_DEFMARK  = 'TD_DEFMARK:';
export const TAG_REF      = 'TD_REF:';
export const TAG_REFPAD   = 'TD_REFPAD:'; // CR-041/B-072: reference-only padding dot — distinct from TAG_REF so it's excluded from "this reference's own ink" wherever that must NOT include the synthetic dot (recovery), while still resolvable alongside TAG_REF wherever it must (insert, redefine rebuild, disambiguation)
export const TAG_REFLINK  = 'TD_REFLINK:';
export const TAG_DEFLINE  = 'TD_DEFLINE:';
export const TAG_DEFCONTENT = 'TD_DEFCONTENT:';
export const TAG_TABLE    = 'TD_TABLE:';
export const TAG_HL       = 'TD_HL:';
export const TAG_WARN     = 'TD_WARN:';
export const TAG_REPORT   = 'TD_REPORT:'; // marks the orphan-report page's title element
export const TAG_USAGES_REPORT = 'TD_UREPORT:'; // marks the usages-report page's title element (CR-002) — distinct from TAG_REPORT so the two report pages can't be mistaken for each other

export const SCHEMA_V = 1;

// ≝ definition marker TEXT element — same proven sizing as collapse_expand icon.
// ≝ renders as "def" over a bar (clearer than ≜'s triangle); confirmed on-device.
export const DEFMARK_GLYPH     = '≝';
export const DEFMARK_FONT_SIZE = 40;
export const DEFMARK_SIZE      = 50; // px
export const DEFMARK_OFFSET_X  = 56; // px — extra horizontal gap from the term's strokes (CR-029: roughly DEFMARK_SIZE's own width)

// Purely-visual underline below a term (F-011) — no navigation, unlike
// a reference's stroke-link underline. Thinner/darker than the highlight
// frame so it reads as a text-style underline, not a highlight box.
export const DEFLINE_PEN_COLOR = 0x00; // black
export const DEFLINE_PEN_TYPE  = 10;   // fineliner (solid)
export const DEFLINE_PEN_WIDTH = 100; // SDK minimum for a GEO_polygon's penWidth
export const DEFLINE_PAD       = 30;   // px — vertical gap below the term's strokes


// Transient highlight GEO styling (TD_HL outline on the term's page).
export const HL_PEN_COLOR = 0xC9; // light grey
export const HL_PEN_TYPE  = 10;   // fineliner (solid)
export const HL_PEN_WIDTH = 300;

// Orphan-warning TEXT element styling (⚠ placed near orphaned references).
export const WARN_GLYPH     = '⚠';
export const WARN_FONT_SIZE = 40;
export const WARN_SIZE      = 55;

// Orphan-report page layout: grouped by term, one ink preview + one Link
// per orphaned reference per group, plus a page title. Groups are capped by
// vertical space (height budget), not a flat row count.
export const REPORT_TITLE_TEXT       = 'Orphaned References Report';
export const USAGES_REPORT_TITLE_TEXT = 'Term Usages Report';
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
