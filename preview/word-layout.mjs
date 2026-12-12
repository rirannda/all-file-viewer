import {readFile} from 'node:fs/promises'

// Extend the pinned reamkit .doc reader before bundling. The reader discards
// these MS-DOC properties before the public FlowDoc API can see them.
// Require each anchor once so a library update cannot silently skip a fix.
function apply(source, changes) {
  for (const [anchor, value] of changes) {
    const at=source.indexOf(anchor)
    if (at<0 || at!==source.lastIndexOf(anchor)) throw Error('Review .doc reader: '+anchor)
    source=source.slice(0,at)+value+source.slice(at+anchor.length)
  }
  return source
}

const decode=[
  ['case SPRM_C_FBOLD:',`
    case 0x2a42: // sprmCIco: zero restores automatic foreground colour.
      named.ink = d[s.op] ? ICO_RGB[d[s.op]] : null;
      break;
    case 0x6870: // sprmCCv: COLORREF r, g, b, fAuto (takes precedence over the fallback palette).
      named.ink = d[s.op+3] ? null : colorHex(d[s.op],d[s.op+1],d[s.op+2]);
      break;
    case 0x0837: named.strike = toggleBool(d[s.op], style.strike); break;
    case 0x2a48: named.script = d[s.op]; break;
    case SPRM_C_FBOLD:`],
  ['return a.bold === b.bold', 'return a.ink === b.ink && a.strike === b.strike && a.script === b.script && a.bold === b.bold'],
  ['let spaceAfterTwips;', 'let spaceAfterTwips; const layout = {};'],
  ['case SPRM_P_JC:',`
    case 0x6412: { // sprmPDyaLine: 240 units per line or signed twips.
      const line = i16(d,s.op);
      if (line) {
        layout.spacingLine = Math.abs(line) / 20;
        layout.spacingLineRule = i16(d,s.op+2) ? "auto" : line < 0 ? "exact" : "atLeast";
      }
      break;
    }
    case 0x9407: layout.rowHeightTwips = i16(d,s.op); break; // sprmTDyaRowHeight
    case 0x3404: layout.isHeader = d[s.op] !== 0; break;
    case SPRM_P_JC:`],
  ['...spaceAfterTwips !== void 0', '...layout, ...spaceAfterTwips !== void 0'],
  // Do not let a short row's shading or cell descriptors read following properties.
  ['tcBase + i * 20 + 20 <= d.length','tcBase + i * 20 + 20 <= s.op + s.len'],
  ['s.op + i * 10 + 10 <= d.length','s.op + i * 10 + 10 <= s.op + s.len']
]

const project=[
  ['...p.bold ? { bold: true }',`...p.ink ? {colorHex:p.ink} : {},
    ...p.strike ? {strike:true} : {},
    ...p.script === 1 ? {verticalAlign:"superscript"} : p.script === 2 ? {verticalAlign:"subscript"} : {},
    ...p.bold ? { bold: true }`],
  ['...p.spaceAfterTwips !== void 0',`...p.spacingLine ? {spacingLine:p.spacingLine,spacingLineRule:p.spacingLineRule} : {},
    ...p.spaceAfterTwips !== void 0`],
  // U+200B is a sentinel for blank lines. It renders as a missing glyph with
  // some fonts. Keep the paragraph and line height but omit the glyph.
  ['var ZERO_WIDTH_SPACE = "\u200b";','var ZERO_WIDTH_SPACE = "";'],
  ['const rawRows = [];','const rawRows = []; const rowFormats = [];'],
  ['rawRows.push(buildRawRow(rowParas, resources, edges, markers));\n\t\t\trowParas = [];',`
      const h = p.props.rowHeightTwips;
      rowFormats.push({
        ...(h ? {height:Math.abs(h)/20,heightRule:h<0?"exact":"atLeast"} : {}),
        ...(p.props.isHeader ? {isHeader:true} : {})
      });
      rawRows.push(buildRawRow(rowParas, resources, p.props.cellEdgesTwips || edges, markers));
      rowParas = [];`],
  ['rawRows.map((cells) => ({\n\t\tproperties: {},','rawRows.map((cells,i) => ({\n\t\tproperties: rowFormats[i] || {},'],
  ['borders: TABLE_BORDERS,', 'borders: group.some(p => p.props.cellDescriptors) ? {} : TABLE_BORDERS,'],
  // A carriage return within a cell is another paragraph, not another column.
  ['let col = 0;\n\tfor (const p of rowParas) {',`let col = 0;
    const delimited = rowParas.some(p => p.cellMark && !p.props.rowEnd);
    let content = [];
    for (const p of rowParas) {`],
  ['if (p.props.rowEnd && isBlank(p)) continue;',`
      if (!p.props.rowEnd || !isBlank(p)) content.push(...mapParagraph(p,resources,markers));
      if (!content.length || (delimited && !p.cellMark && !p.props.rowEnd && p!==rowParas[rowParas.length-1])) continue;`],
  ['content: mapParagraph(p, resources, markers),','content,'],
  ['\n\t\tcol++;\n\t}', '\n\t\tcontent = []; col++;\n\t}']
]

export const wordLayout = {
  name:'word-layout',
  setup(build) {
    // The bundled Japanese substitute has one em of ascent + descent and
    // zero leading. Preserve explicit line spacing and leave the requested
    // multiplier to Word's normal line breaker. Only pad automatic CJK lines.
    build.onLoad({filter:/[\\/]reamkit[\\/]dist[\\/]esm[\\/]layout[\\/]styled-layout\.js$/},async ({path})=>({
      contents:apply(await readFile(path,'utf8'),[
        ['const above = m.ascentPt + m.lineGapPt;', String.raw`const above = leading.model === "word" && resolved.spacingLineRule === "auto" &&
            /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(t.text)
          ? Math.max(m.ascentPt + m.lineGapPt, t.fontSizePt * 1.3 - m.descentPt)
          : m.ascentPt + m.lineGapPt;`]
      ])
    }))
    build.onLoad({filter:/[\\/]reamkit[\\/]dist[\\/]esm[\\/]word[\\/]doc[\\/]doc-(text|reader)\.js$/},async ({path})=>({
      contents:apply(await readFile(path,'utf8'),path.endsWith('doc-text.js')?decode:project)
    }))
  }
}
