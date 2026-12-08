export const LOG = '[TermDefinition]';

export const BUILD_TAG = 's1r11';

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

// Result-list context strip (CR-001, tuned on-device): a page-px window
// this wide, centred on the reference, from ABOVE px over its top to BELOW
// px under its bottom, drawn at SCALE of its real size.
export const RESULT_STRIP_PAGE_WIDTH = 1200;
export const RESULT_STRIP_ABOVE      = 10;
export const RESULT_STRIP_BELOW      = 35;
export const RESULT_STRIP_SCALE      = 0.6;
