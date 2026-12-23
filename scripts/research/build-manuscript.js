#!/usr/bin/env node
/* Build the LeadReach OAJDA manuscript .docx from the markdown source.
 * Academic scene (docx skill): TNR/SimSun, pure black, 1.5x spacing, three-line tables,
 * R5 Clean White cover, 3-zone page numbering (cover / roman front / arabic body).
 * eslint-disable @typescript-eslint/no-require-imports — intentional CommonJS
 * build script (matches the other CJS scripts under scripts/). */
/* eslint-disable @typescript-eslint/no-require-imports */
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  ImageRun, Header, Footer, PageNumber, NumberFormat, SectionType,
  AlignmentType, HeadingLevel, WidthType, BorderStyle, ShadingType,
  TableLayoutType, TabStopType,
} = require("docx");
const fs = require("fs");
const path = require("path");

const szMod = require("image-size");
const imageSize = szMod.imageSize || szMod.default || szMod;

const ROOT = "/home/z/my-project";
const MD = path.join(ROOT, "docs", "research", "leadreach-oajda-manuscript.md");
const OUT = path.join(ROOT, "docs", "research", "LeadReach_OAJDA_Manuscript.docx");

const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

function safeText(v, ph) {
  if (v === undefined || v === null || v === "" || String(v) === "NaN" || String(v) === "undefined") {
    return ph || "N/A";
  }
  return String(v);
}

/* ── Markdown parsing ─────────────────────────────────────────── */
const raw = fs.readFileSync(MD, "utf8");
const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n/);
const meta = {};
for (const line of (fmMatch ? fmMatch[1] : "").split("\n")) {
  const m = line.match(/^([a-z_]+):\s*"?(.*?)"?$/);
  if (m) meta[m[1]] = m[2];
}
const body = raw.slice((fmMatch ? fmMatch[0].length : 0));

function parseInline(text) {
  // **bold**, *italic*, `code`
  const runs = [];
  let rest = String(text);
  const re = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
  let last = 0, m;
  while ((m = re.exec(rest)) !== null) {
    if (m.index > last) runs.push({ text: rest.slice(last, m.index) });
    if (m[1].startsWith("**")) runs.push({ text: m[1].slice(2, -2), bold: true });
    else if (m[1].startsWith("*")) runs.push({ text: m[1].slice(1, -1), italics: true });
    else runs.push({ text: m[1].slice(1, -1), code: true });
    last = m.index + m[1].length;
  }
  if (last < rest.length) runs.push({ text: rest.slice(last) });
  return runs.length ? runs : [{ text: rest }];
}

/* ── Cover (R5 Clean White, academic) ─────────────────────────── */
function estimateTextWidth(text, pt) {
  let w = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    const isCJK = (code >= 0x4E00 && code <= 0x9FFF) || (code >= 0x3000 && code <= 0x303F) ||
      (code >= 0xFF00 && code <= 0xFFEF);
    w += isCJK ? pt * 20 : pt * 11;
  }
  return w;
}

function splitTitleLines(title, charsPerLine) {
  if (title.length <= charsPerLine) return [title];
  const breakAfter = new Set([..."，。、；：！？", ..."的与和及之在于为", ..."-_—–·/", ..." \t"]);
  const lines = [];
  let remaining = title;
  while (remaining.length > charsPerLine) {
    let breakAt = -1;
    for (let i = charsPerLine; i >= Math.floor(charsPerLine * 0.6); i--) {
      if (i < remaining.length && breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
    }
    if (breakAt === -1) {
      const limit = Math.min(remaining.length, Math.ceil(charsPerLine * 1.3));
      for (let i = charsPerLine + 1; i < limit; i++) {
        if (breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
      }
    }
    if (breakAt === -1) breakAt = charsPerLine;
    lines.push(remaining.slice(0, breakAt).trim());
    remaining = remaining.slice(breakAt).trim();
  }
  if (remaining) lines.push(remaining);
  if (lines.length > 1 && lines[lines.length - 1].length <= 2) {
    const last = lines.pop();
    lines[lines.length - 1] += " " + last;
  }
  return lines;
}

function calcTitleLayoutMixed(title, maxWidthTwips, preferredPt = 36, minPt = 24) {
  let titlePt = preferredPt, lines = null;
  while (titlePt >= minPt) {
    const avgW = estimateTextWidth(title, titlePt) / Math.max(title.length, 1);
    const cpl = Math.max(2, Math.floor(maxWidthTwips / avgW));
    const cand = splitTitleLines(title, cpl);
    if (cand.length <= 3 && cand.every((l) => estimateTextWidth(l, titlePt) <= maxWidthTwips)) {
      lines = cand; break;
    }
    titlePt -= 2;
  }
  if (!lines) {
    const avgW = estimateTextWidth(title, minPt) / Math.max(title.length, 1);
    lines = splitTitleLines(title, Math.max(2, Math.floor(maxWidthTwips / avgW)));
    titlePt = minPt;
  }
  return { titlePt, titleLines: lines };
}

function calcR5MetaLayout(metaEntries, fontPt = 12) {
  const maxLabelLen = Math.max(...metaEntries.map((e) => [...e[0]].length));
  const labelNeedTw = (maxLabelLen + 2) * fontPt * 13; // Latin labels (generous width)
  const valueNeedTw = 5000;
  const totalNeedTw = labelNeedTw + valueNeedTw;
  const tablePct = Math.min(75, Math.max(55, Math.ceil((totalNeedTw / 11906) * 100)));
  const rawLabelPct = Math.ceil((labelNeedTw / ((tablePct / 100) * 11906)) * 100);
  return { tablePct, labelPct: Math.max(25, Math.min(45, rawLabelPct)) };
}

function buildR5MetaTable(metaEntries) {
  const { tablePct, labelPct } = calcR5MetaLayout(metaEntries);
  const valuePct = 100 - labelPct;
  const bottomBorder = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const rows = metaEntries.map(([label, value]) => new TableRow({
    cantSplit: true,
    children: [
      new TableCell({
        width: { size: labelPct, type: WidthType.PERCENTAGE },
        borders: noBorders,
        margins: { top: 60, bottom: 60, left: 0, right: 0 },
        children: [new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 60, after: 60, line: 400 },
          children: [new TextRun({ text: label + ":", size: 24,
            font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
        })],
      }),
      new TableCell({
        width: { size: valuePct, type: WidthType.PERCENTAGE },
        borders: { top: NB, left: NB, right: NB, bottom: bottomBorder },
        margins: { top: 60, bottom: 60, left: 80, right: 0 },
        children: [new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 60, after: 60, line: 400 },
          children: [new TextRun({ text: safeText(value), size: 24,
            font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
        })],
      }),
    ],
  }));
  return new Table({
    width: { size: tablePct, type: WidthType.PERCENTAGE },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows,
  });
}

function buildCoverR5(cfg) {
  const PAGE_H = 16838, SAFETY = 1200;
  const safeH = PAGE_H - SAFETY;
  const simMarginLR = 1701, simMarginT = 1200;
  const contentW = 11906 - simMarginLR * 2;

  const { titlePt, titleLines } = calcTitleLayoutMixed(cfg.title, contentW, 30, 24);
  const titleSize = titlePt * 2;

  const metaEntries = cfg.metaEntries || [];
  const titleTotalH = titleLines.length * (titlePt * 23 + 200);
  const subtitleH = cfg.subtitle ? 2 * (15 * 23 + 300) : 0; // subtitle wraps to ~2 lines
  const metaRowH = 520;
  const metaTableH = metaEntries.length * metaRowH;
  const footerH = cfg.footerRight ? (12 * 23 + 200) : 0;
  const spacerParas = 3 * 350;
  const fixedH = titleTotalH + subtitleH + metaTableH + footerH + spacerParas;
  const remaining = Math.max(safeH - fixedH, 600);

  const topSpacing = Math.min(Math.floor(remaining * 0.28) + simMarginT, 4200);
  const midSpacing = Math.min(Math.floor((remaining - simMarginT) * 0.18), 2000);
  const bottomSpacing = Math.max(Math.min(remaining - topSpacing + simMarginT - midSpacing, 5500), 400);

  const children = [];
  children.push(new Paragraph({ spacing: { before: topSpacing } }));

  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: i < titleLines.length - 1 ? 120 : 300,
        line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: titleLines[i], size: titleSize, bold: true,
        color: "000000", font: { ascii: "Times New Roman", eastAsia: "SimHei" } })],
    }));
  }

  if (cfg.subtitle) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200, line: Math.ceil(15 * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: cfg.subtitle, size: 30,
        color: "000000", font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
    }));
  }

  children.push(new Paragraph({ spacing: { before: midSpacing } }));
  if (metaEntries.length > 0) children.push(buildR5MetaTable(metaEntries));
  children.push(new Paragraph({ spacing: { before: bottomSpacing } }));

  if (cfg.footerRight) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: cfg.footerRight, size: 24, color: "404040",
        font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
    }));
  }

  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: PAGE_H, rule: "exact" },
      children: [new TableCell({
        shading: { type: ShadingType.CLEAR, fill: "FFFFFF" },
        borders: noBorders, verticalAlign: "top",
        margins: { left: simMarginLR, right: simMarginLR },
        children,
      })],
    })],
  })];
}

/* ── Body builders (academic scene) ───────────────────────────── */
const TNR = { ascii: "Times New Roman", eastAsia: "SimSun" };
const TNRH = { ascii: "Times New Roman", eastAsia: "SimHei" };

function textRuns(inlines, size) {
  return inlines.map((r) => new TextRun({
    text: r.text, bold: !!r.bold, italics: !!r.italics,
    size: size, color: "000000",
    font: r.code ? { ascii: "Courier New", eastAsia: "SimSun" } : TNR,
  }));
}

function bodyPara(text) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { firstLine: 480 },
    spacing: { line: 360 },
    children: textRuns(parseInline(text), 24),
  });
}

function listPara(text) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { left: 480, hanging: 360 },
    spacing: { line: 360, after: 80 },
    children: textRuns(parseInline(text), 24),
  });
}

function notePara(text) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, before: 80, after: 200 },
    children: textRuns(parseInline(text), 18).map((r) => r),
  });
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    alignment: AlignmentType.CENTER,
    spacing: { before: 480, after: 360, line: 360 },
    children: [new TextRun({ text, bold: true, size: 32, color: "000000", font: TNRH })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 360, after: 240, line: 360 },
    children: [new TextRun({ text, bold: true, size: 30, color: "000000", font: TNRH })],
  });
}

function figureBlock(alt, imgPath) {
  const abs = path.join(path.dirname(MD), imgPath);
  const buf = fs.readFileSync(abs);
  const dims = imageSize(buf);
  const aspect = dims.height / dims.width;
  let displayWidth = 580;
  let displayHeight = Math.round(displayWidth * aspect);
  if (displayHeight > 860) {
    displayHeight = 860;
    displayWidth = Math.round(displayHeight / aspect);
  }
  const capMatch = alt.match(/^(Figure \d+:)\s*(.*)$/);
  const capRuns = capMatch
    ? [new TextRun({ text: capMatch[1] + " ", bold: true, size: 21, color: "000000", font: TNR }),
       new TextRun({ text: capMatch[2], size: 21, color: "000000", font: TNR })]
    : [new TextRun({ text: alt, size: 21, color: "000000", font: TNR })];
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 240, after: 60 },
      children: [new ImageRun({ data: buf, type: "png",
        transformation: { width: displayWidth, height: displayHeight } })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 240, line: 312 },
      children: capRuns,
    }),
  ];
}

function isNumericCell(t) {
  return /^[+\d][\d,.%\s+—–-]*$/.test(t) || /^—$/.test(t);
}

function colWidthsPct(header, dataRows) {
  const n = header.length;
  const usablePt = 439;   // A4 usable width in points
  const cellMarginsPt = 11;
  const charPt = 6.2;     // generous avg char width at 10.5pt
  const longestWord = (s) =>
    String(s).split(/[\s\-—/]+/).filter(Boolean).reduce((a, b) => Math.max(a, b.length), 0);
  const minPt = header.map((h, c) => {
    const lens = dataRows.map((r) => longestWord(r[c] || ""));
    const lw = Math.max(2, longestWord(h), ...(lens.length ? lens : [2]));
    return lw * charPt + cellMarginsPt;
  });
  const weights = header.map((h, c) =>
    Math.max(...dataRows.map((r) => (r[c] || "").length), h.length, 2));
  const totalW = weights.reduce((a, b) => a + b, 0);
  const slackPt = Math.max(0, usablePt - minPt.reduce((a, b) => a + b, 0));
  const pct = minPt.map((m, i) => m + (slackPt * weights[i]) / totalW);
  let pcts = pct.map((p) => (p / usablePt) * 100);
  // round to integers summing to 100, respecting each column's minimum
  const minPct = minPt.map((m) => Math.ceil((m / usablePt) * 100));
  let rounded = pcts.map((p, i) => Math.max(Math.round(p), minPct[i]));
  let diff = 100 - rounded.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (diff !== 0 && guard < 400) {
    const order = rounded.map((r, i) => [r - minPct[i], i]).sort((a, b) => b[0] - a[0]);
    if (diff > 0) { rounded[order[order.length - 1][1]] += 1; diff -= 1; }
    else {
      const cand = order.find((o) => o[0] > 1);
      if (!cand) break;
      rounded[cand[1]] -= 1; diff += 1;
    }
    guard += 1;
  }
  return rounded;
}

function threeLineTable(caption, pipeRows) {
  const header = pipeRows[0];
  const dataRows = pipeRows.slice(1).filter((r) => !r.every((c) => c === ""));
  const widths = colWidthsPct(header, dataRows);
  const capMatch = caption.match(/^(Table \d+:)\s*(.*)$/);
  const out = [];
  out.push(new Paragraph({
    keepNext: true,
    alignment: AlignmentType.CENTER,
    spacing: { before: 240, after: 100, line: 312 },
    children: capMatch
      ? [new TextRun({ text: capMatch[1] + " ", bold: true, size: 21, color: "000000", font: TNR }),
         new TextRun({ text: capMatch[2], size: 21, color: "000000", font: TNR })]
      : [new TextRun({ text: caption, size: 21, color: "000000", font: TNR })],
  }));
  const mkCell = (text, isHeader, colIdx) => {
    const inlines = parseInline(text);
    const numeric = !isHeader && isNumericCell(text);
    return new TableCell({
      width: { size: widths[colIdx] || Math.floor(100 / (header.length || 1)), type: WidthType.PERCENTAGE },
      borders: isHeader
        ? { top: NB, left: NB, right: NB, bottom: { style: BorderStyle.SINGLE, size: 2, color: "000000" } }
        : noBorders,
      margins: { top: 40, bottom: 40, left: 100, right: 100 },
      children: [new Paragraph({
        alignment: isHeader ? AlignmentType.CENTER : (numeric ? AlignmentType.RIGHT : AlignmentType.LEFT),
        spacing: { line: 276 },
        children: inlines.map((r) => new TextRun({
          text: r.text, bold: isHeader || !!r.bold, italics: !!r.italics,
          size: 21, color: "000000",
          font: r.code ? { ascii: "Courier New", eastAsia: "SimSun" } : TNR,
        })),
      })],
    });
  };
  out.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
      left: NB, right: NB, insideHorizontal: NB, insideVertical: NB,
    },
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true,
        children: header.map((c, i) => mkCell(c, true, i)) }),
      ...dataRows.map((r) => new TableRow({ cantSplit: true,
        children: r.map((c, i) => mkCell(c, false, i)) })),
    ],
  }));
  out.push(new Paragraph({ spacing: { after: 160 }, children: [] }));
  return out;
}

function equationBlock(text) {
  const m = text.match(/^(.*?)\s*\((\d)\)\s*$/);
  const formula = m ? m[1] : text;
  const num = m ? m[2] : null;
  const runs = [new TextRun({ text: "\t", size: 24, font: TNR })];
  parseInline(formula).forEach((r) => runs.push(new TextRun({
    text: r.text, italics: !/\d/.test(r.text), size: 24, color: "000000", font: TNR })));
  if (num) runs.push(new TextRun({ text: "\t(" + num + ")", size: 24, color: "000000", font: TNR }));
  return new Paragraph({
    tabStops: [
      { type: TabStopType.CENTER, position: 4400 },
      { type: TabStopType.RIGHT, position: 8800 },
    ],
    spacing: { before: 160, after: 160, line: 360 },
    children: runs,
  });
}

function refPara(text) {
  return new Paragraph({
    indent: { left: 420, hanging: 420 },
    spacing: { line: 360, after: 60 },
    alignment: AlignmentType.LEFT,
    children: textRuns(parseInline(text), 21),
  });
}

/* ── Walk the markdown body ───────────────────────────────────── */
function buildBodyChildren() {
  const children = [];
  const allLines = body.split("\n");
  // The Abstract section is rendered by the front-matter section; skip it here.
  let bodyStart = allLines.findIndex((l) => /^## 1\.\s/.test(l.trim()));
  if (bodyStart < 0) bodyStart = 0;
  const lines = allLines.slice(bodyStart);
  let inReferences = false;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed === "") { i++; continue; }

    if (trimmed.startsWith("## ")) {
      const t = trimmed.slice(3).trim();
      inReferences = /^references$/i.test(t);
      children.push(h1(t));
      i++; continue;
    }
    if (trimmed.startsWith("### ")) {
      children.push(h2(trimmed.slice(4).trim()));
      i++; continue;
    }
    if (trimmed.startsWith("![")) {
      const m = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
      if (m) children.push(...figureBlock(m[1], m[2]));
      i++; continue;
    }
    if (/^Table \d+:/.test(trimmed)) {
      const caption = trimmed;
      const pipeRows = [];
      let j = i + 1;
      // skip blank lines between the caption and the pipe table
      while (j < lines.length && lines[j].trim() === "") j++;
      while (j < lines.length && lines[j].trim().startsWith("|")) {
        const cells = lines[j].trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{3,}:?$/.test(c))) pipeRows.push(cells);
        j++;
      }
      children.push(...threeLineTable(caption, pipeRows));
      i = j; continue;
    }
    if (trimmed.startsWith("!EQ")) {
      children.push(equationBlock(trimmed.slice(3).trim()));
      i++; continue;
    }
    if (inReferences && /^\[\d+\]/.test(trimmed)) {
      children.push(refPara(trimmed));
      i++; continue;
    }
    if (/^\d+\.\s/.test(trimmed)) {
      children.push(listPara(trimmed));
      i++; continue;
    }
    if (trimmed.startsWith("Notes:")) {
      children.push(notePara(trimmed));
      i++; continue;
    }
    // plain paragraph: merge soft-wrapped lines until blank
    const para = [trimmed];
    let j = i + 1;
    while (j < lines.length && lines[j].trim() !== "" && !/^(#{2,3} |!\[|Table \d+:|!EQ|\[\d+\]|\d+\.\s|Notes:)/.test(lines[j].trim())) {
      para.push(lines[j].trim());
      j++;
    }
    const joined = para.join(" ");
    if (/^\*\*Keywords:\*\*/.test(joined)) {
      const kw = joined.replace(/^\*\*Keywords:\*\*:?\s*/, "");
      children.push(new Paragraph({
        spacing: { before: 160, after: 240, line: 360 },
        children: [
          new TextRun({ text: "Keywords: ", bold: true, size: 24, color: "000000", font: TNRH }),
          new TextRun({ text: kw, size: 24, color: "000000", font: TNR }),
        ],
      }));
    } else {
      children.push(bodyPara(joined));
    }
    i = j;
  }
  return children;
}

/* ── Headers / footers ────────────────────────────────────────── */
function runningHeader() {
  return new Header({
    children: [new Paragraph({
      alignment: AlignmentType.CENTER,
      border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" } },
      children: [new TextRun({ text: safeText(meta.running_head, "Manuscript"),
        size: 18, color: "333333", font: TNR })],
    })],
  });
}

function pageFooter() {
  return new Footer({
    children: [new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({ text: "- ", size: 21, font: TNR }),
        new TextRun({ children: [PageNumber.CURRENT], size: 21, font: TNR }),
        new TextRun({ text: " -", size: 21, font: TNR }),
      ],
    })],
  });
}

/* ── Abstract front-matter section children ───────────────────── */
function buildAbstractChildren() {
  const children = [];
  const lines = body.split("\n");
  let started = false, done = false, para = [];
  const flush = () => {
    if (para.length) {
      children.push(new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: { firstLine: 480 },
        spacing: { line: 360 },
        children: textRuns(parseInline(para.join(" ")), 24),
      }));
      para = [];
    }
  };
  for (const line of lines) {
    const t = line.trim();
    if (!started) {
      if (t === "## Abstract") { started = true; children.push(h1("Abstract")); }
      continue;
    }
    if (t.startsWith("## ")) { flush(); done = true; break; }
    if (/^\*\*Keywords:\*\*/.test(t)) {
      flush();
      const kw = t.replace(/^\*\*Keywords:\*\*:?\s*/, "");
      children.push(new Paragraph({
        spacing: { before: 160, after: 120, line: 360 },
        children: [
          new TextRun({ text: "Keywords: ", bold: true, size: 24, color: "000000", font: TNRH }),
          new TextRun({ text: kw, size: 24, color: "000000", font: TNR }),
        ],
      }));
      continue;
    }
    if (t === "") { flush(); continue; }
    para.push(t);
  }
  return children;
}

/* ── Assemble document ────────────────────────────────────────── */
const coverCfg = {
  title: safeText(meta.title, "Manuscript Title"),
  subtitle: safeText(meta.subtitle, ""),
  metaEntries: [
    ["Author", safeText(meta.author)],
    ["Affiliation", safeText(meta.affiliation)],
    ["ORCID", safeText(meta.orcid)],
    ["Correspondence", safeText(meta.correspondence)],
    ["Manuscript type", safeText(meta.manuscript_type)],
    ["Target journal", safeText(meta.target_journal)],
    ["Date", safeText(meta.date)],
  ],
  footerRight: "Original research manuscript — " + safeText(meta.date, "December 2026"),
};

const pageProps = {
  size: { width: 11906, height: 16838 },
  margin: { top: 1440, bottom: 1440, left: 1701, right: 1417, header: 850, footer: 992 },
};

const doc = new Document({
  creator: safeText(meta.author, "Author"),
  title: safeText(meta.title),
  description: "Manuscript prepared for the Open Access Journal of Data Science & Artificial Intelligence",
  styles: {
    default: {
      document: {
        run: { font: TNR, size: 24, color: "000000" },
        paragraph: { spacing: { line: 360 } },
      },
      heading1: {
        run: { font: TNRH, size: 32, bold: true, color: "000000" },
        paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 480, after: 360, line: 360 } },
      },
      heading2: {
        run: { font: TNRH, size: 30, bold: true, color: "000000" },
        paragraph: { spacing: { before: 360, after: 240, line: 360 } },
      },
      heading3: {
        run: { font: TNRH, size: 28, bold: true, color: "000000" },
        paragraph: { spacing: { before: 240, after: 120, line: 360 } },
      },
    },
  },
  sections: [
    { // Section 1: cover — no page number, no header/footer
      properties: {
        page: { size: { width: 11906, height: 16838 },
          margin: { top: 0, bottom: 0, left: 0, right: 0 } },
      },
      children: buildCoverR5(coverCfg),
    },
    { // Section 2: abstract front matter — Roman numerals from i
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { ...pageProps, pageNumbers: { start: 1, formatType: NumberFormat.UPPER_ROMAN } },
      },
      headers: { default: runningHeader() },
      footers: { default: pageFooter() },
      children: buildAbstractChildren(),
    },
    { // Section 3: body — Arabic from 1
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { ...pageProps, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } },
      },
      headers: { default: runningHeader() },
      footers: { default: pageFooter() },
      children: buildBodyChildren(),
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  console.log("WROTE " + OUT + " (" + Math.round(buf.length / 1024) + " KB)");
});
