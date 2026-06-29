import {PluginCommAPI} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';

// Build a stroke-link element (category=1, solid underline, tap-to-jump) whose
// controlTrailNums are the numInPage values of the ref strokes it covers.
// Must be inserted AFTER the ref strokes exist and their numInPage are known.
export async function buildStrokeLinkEl(
  filePath: string,
  linkPage: number,
  defPage: number,
  controlNums: number[],
): Promise<any | null> {
  const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.LINK);
  if (!cr?.success || !cr.result) {
    console.error(`${LOG} buildStrokeLinkEl: createElement(LINK) failed`);
    return null;
  }
  const el: any = cr.result;
  el.link = {
    category: 1,
    X: 1, Y: 1, width: 1, height: 1, // placeholder — SDK recomputes from controlTrailNums
    page: linkPage,
    style: 0,       // solid underline
    linkType: 0,    // note-page link
    destPath: filePath,
    destPage: defPage,
    fontSize: 0, fullText: '', showText: '', italic: 0,
    controlTrailNums: controlNums,
  };
  el.pageNum = linkPage;
  return el;
}
