
import { RosterItem, SchoolClass, SchoolYear, Student } from '../types/school';
import {
  buildActiveDiaryNumberMap,
  buildClassRoster,
  compareStudentNames,
  formatDateBR,
  formatDateTimeBR,
  getDocumentProgress,
  requiresBoletimAnterior,
} from './schoolRules';

/**
 * Pure TypeScript, zero-dependency, 100% offline PDF 1.4 generator.
 * Produces genuine selectable-text multi-page Landscape A4 PDF files with full
 * Brazilian Portuguese accents (WinAnsiEncoding) and triggers a direct .pdf download
 * (works seamlessly in browsers without opening print dialogs).
 */

const WINANSI_SPECIAL: Record<number, number> = {
  0x20ac: 0x80, // €
  0x201a: 0x82, // ‚
  0x0192: 0x83, // ƒ
  0x201e: 0x84, // „
  0x2026: 0x85, // …
  0x2020: 0x86, // †
  0x2021: 0x87, // ‡
  0x02c6: 0x88, // ˆ
  0x2030: 0x89, // ‰
  0x0160: 0x8a, // Š
  0x2039: 0x8b, // ‹
  0x0152: 0x8c, // Œ
  0x017d: 0x8e, // Ž
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x02dc: 0x98, // ˜
  0x2122: 0x99, // ™
  0x0161: 0x9a, // š
  0x203a: 0x9b, // ›
  0x0153: 0x9c, // œ
  0x017e: 0x9e, // ž
  0x0178: 0x9f, // Ÿ
};

function encodeWinAnsiPdfLiteral(text: string): string {
  const safe = String(text ?? '')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/[\r\n\t]+/g, ' ');
  let out = '(';
  for (let i = 0; i < safe.length; i += 1) {
    const code = safe.charCodeAt(i);
    let byte = 0x3f; // '?'
    if (code >= 0x20 && code <= 0x7e) {
      byte = code;
    } else if (code >= 0xa0 && code <= 0xff) {
      byte = code;
    } else if (WINANSI_SPECIAL[code] !== undefined) {
      byte = WINANSI_SPECIAL[code];
    }

    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += '\\' + String.fromCharCode(byte);
    } else if (byte >= 0x20 && byte <= 0x7e) {
      out += String.fromCharCode(byte);
    } else {
      out += '\\' + byte.toString(8).padStart(3, '0');
    }
  }
  return out + ')';
}

function truncateText(text: string, maxChars: number): string {
  const s = String(text ?? '').trim();
  if (s.length <= maxChars) return s;
  return s.slice(0, Math.max(1, maxChars - 1)) + '…';
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '1d4ed8';
  return [
    Number((parseInt(clean.slice(0, 2), 16) / 255).toFixed(3)),
    Number((parseInt(clean.slice(2, 4), 16) / 255).toFixed(3)),
    Number((parseInt(clean.slice(4, 6), 16) / 255).toFixed(3)),
  ];
}

function stringToLatin1Bytes(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

interface PdfBookmark {
  title: string;
  pageIndex: number;
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  // If there are remaining words after maxLines, append truncated tail to last line
  const joinedCount = lines.join(' ').split(/\s+/).length;
  if (joinedCount < words.length && lines.length > 0) {
    const remaining = words.slice(joinedCount).join(' ');
    lines[lines.length - 1] = truncateText(`${lines[lines.length - 1]} ${remaining}`, maxChars);
  }
  return lines.slice(0, maxLines).map((l) => truncateText(l, maxChars));
}

function assemblePdfBinary(
  pageStreams: string[],
  pageW: number,
  pageH: number,
  bookmarks: PdfBookmark[] = []
): Uint8Array {
  // Object IDs:
  // 1 = Catalog, 2 = Pages, 3 = Helvetica, 4 = Helvetica-Bold
  // For each page i: pageObj = 5 + i*2, contentObj = 6 + i*2
  // Optional Outlines: root = 5 + pages*2, items = root+1 .. root+bookmarks.length
  const objects: string[] = [];
  const pageIds: number[] = [];

  for (let i = 0; i < pageStreams.length; i += 1) {
    pageIds.push(5 + i * 2);
  }

  const hasBookmarks = bookmarks.length > 0;
  const outlinesRootId = 5 + pageStreams.length * 2;

  objects.push(
    hasBookmarks
      ? `1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Outlines ${outlinesRootId} 0 R /PageMode /UseOutlines >>\nendobj\n`
      : '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'
  );
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>\nendobj\n`
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n'
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n'
  );

  for (let i = 0; i < pageStreams.length; i += 1) {
    const pageObjId = 5 + i * 2;
    const contentObjId = 6 + i * 2;
    const stream = pageStreams[i];
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  if (hasBookmarks) {
    const firstItemId = outlinesRootId + 1;
    const lastItemId = outlinesRootId + bookmarks.length;
    objects.push(
      `${outlinesRootId} 0 obj\n<< /Type /Outlines /First ${firstItemId} 0 R /Last ${lastItemId} 0 R /Count ${bookmarks.length} >>\nendobj\n`
    );
    for (let i = 0; i < bookmarks.length; i += 1) {
      const itemId = firstItemId + i;
      const targetPageObjId = 5 + bookmarks[i].pageIndex * 2;
      const prevPart = i > 0 ? ` /Prev ${itemId - 1} 0 R` : '';
      const nextPart = i < bookmarks.length - 1 ? ` /Next ${itemId + 1} 0 R` : '';
      objects.push(
        `${itemId} 0 obj\n<< /Title ${encodeWinAnsiPdfLiteral(bookmarks[i].title)} /Parent ${outlinesRootId} 0 R${prevPart}${nextPart} /Dest [${targetPageObjId} 0 R /Fit] >>\nendobj\n`
      );
    }
  }

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return stringToLatin1Bytes(pdf);
}

export interface PdfExportOptions {
  students: Student[];
  classes: SchoolClass[];
  titleSubtitle: string;
  scopeLabel: string;
  accentColor?: string;
  specificClass?: SchoolClass | null;
}

export function buildPdfDocumentBytes(options: PdfExportOptions): Uint8Array {
  const { students, classes, titleSubtitle, accentColor = '#1d4ed8', specificClass } = options;
  const classMap = new Map(classes.map((c) => [c.id, c]));

  let roster: RosterItem[] = [];
  if (specificClass) {
    const yrStudents = students.filter((s) => s.schoolYear === specificClass.schoolYear);
    roster = buildClassRoster(
      specificClass.id,
      specificClass.schoolYear,
      yrStudents,
      undefined,
      specificClass.nextDiaryNumber
    ).sort((a, b) => compareStudentNames(a.student.name, b.student.name));
  } else {
    const years = Array.from(new Set(students.map((s) => s.schoolYear))).sort((a, b) => a - b);
    const activeNums = new Map<string, number | null>();
    for (const yr of years) {
      const yrClasses = classes.filter((c) => c.schoolYear === yr);
      const cIds = yrClasses.map((c) => c.id);
      const highWaterMap = new Map<string, number | undefined>(
        yrClasses.map((c) => [c.id, c.nextDiaryNumber])
      );
      const yrStudents = students.filter((s) => s.schoolYear === yr);
      const map = buildActiveDiaryNumberMap(
        yr as SchoolYear,
        cIds,
        yrStudents,
        undefined,
        highWaterMap
      );
      for (const [sid, num] of map) activeNums.set(sid, num);
    }
    roster = students
      .slice()
      .sort((a, b) => compareStudentNames(a.name, b.name))
      .map((s) => ({
        key: `active_${s.id}_${s.classId}`,
        student: s,
        classId: s.classId,
        isCut: false,
        joinedAt: s.classJoinedAt || s.enrolledAt,
        cutAt: null,
        movedToClassName: null,
        transferredFromClassName: s.transferredFromClassName,
        diaryNumber: activeNums.get(s.id) ?? null,
      }));
  }

  const activeItems = roster.filter((r) => !r.isCut);
  const completeCount = activeItems.filter((r) => getDocumentProgress(r.student).isComplete).length;
  const pendingCount = activeItems.length - completeCount;
  const suporteItems = activeItems.filter((r) => r.student.status.suportePedagogico.active);
  const progItems = activeItems.filter((r) => r.student.status.progressaoParcial.active);
  const showClassCol = !specificClass;

  // Landscape A4 in points
  const PAGE_W = 842;
  const PAGE_H = 595;
  const MARGIN_X = 28;
  const TABLE_W = PAGE_W - MARGIN_X * 2; // 786pt

  const [ar, ag, ab] = hexToRgb01(accentColor);
  const generatedLabel = formatDateTimeBR(new Date().toISOString());

  type ColDef = { key: string; label: string; w: number; align: 'left' | 'center' };
  const cols: ColDef[] = showClassCol
    ? [
        { key: 'num', label: 'Nº', w: 26, align: 'center' },
        { key: 'name', label: 'Nome do Aluno', w: 204, align: 'left' },
        { key: 'cls', label: 'Turma', w: 58, align: 'left' },
        { key: 'mat', label: 'Matrícula', w: 54, align: 'center' },
        { key: 'prot', label: 'Prot.', w: 34, align: 'center' },
        { key: 'bol', label: 'Bol.', w: 34, align: 'center' },
        { key: 'cert', label: 'Cert.', w: 34, align: 'center' },
        { key: 'rg', label: 'RG', w: 32, align: 'center' },
        { key: 'cpf', label: 'CPF', w: 32, align: 'center' },
        { key: 'comp', label: 'Comp.', w: 36, align: 'center' },
        { key: 'foto', label: 'Foto*', w: 34, align: 'center' },
        { key: 'hist', label: 'Hist.', w: 34, align: 'center' },
        { key: 'sit', label: 'Docs', w: 44, align: 'center' },
        { key: 'occ', label: 'Ocorrências', w: 130, align: 'left' },
      ]
    : [
        { key: 'num', label: 'Nº', w: 28, align: 'center' },
        { key: 'name', label: 'Nome do Aluno', w: 242, align: 'left' },
        { key: 'mat', label: 'Matrícula', w: 58, align: 'center' },
        { key: 'prot', label: 'Prot.', w: 36, align: 'center' },
        { key: 'bol', label: 'Bol.', w: 36, align: 'center' },
        { key: 'cert', label: 'Cert.', w: 36, align: 'center' },
        { key: 'rg', label: 'RG', w: 34, align: 'center' },
        { key: 'cpf', label: 'CPF', w: 34, align: 'center' },
        { key: 'comp', label: 'Comp.', w: 38, align: 'center' },
        { key: 'foto', label: 'Foto*', w: 36, align: 'center' },
        { key: 'hist', label: 'Hist.', w: 36, align: 'center' },
        { key: 'sit', label: 'Docs', w: 44, align: 'center' },
        { key: 'occ', label: 'Ocorrências', w: 128, align: 'left' },
      ];

  const computeColX = (colDefs: ColDef[]): number[] => {
    const xs: number[] = [];
    let cx = MARGIN_X;
    for (const c of colDefs) {
      xs.push(cx);
      cx += c.w;
    }
    return xs;
  };

  const colX = computeColX(cols);
  const pageStreams: string[] = [];
  const bookmarks: PdfBookmark[] = [];
  let cmds: string[] = [];

  const drawText = (
    text: string,
    x: number,
    y: number,
    size: number,
    bold: boolean,
    r: number,
    g: number,
    b: number
  ) => {
    cmds.push(
      `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${r} ${g} ${b} rg 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm ${encodeWinAnsiPdfLiteral(text)} Tj ET`
    );
  };

  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number
  ) => {
    cmds.push(`${r} ${g} ${b} rg ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
  };

  const drawLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width: number,
    r: number,
    g: number,
    b: number
  ) => {
    cmds.push(
      `${width} w ${r} ${g} ${b} RG ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`
    );
  };

  // Visual tab strip across the top of section pages so the user sees the 3 sections clearly
  const drawTabStrip = (activeTab: 0 | 1 | 2): number => {
    const stripH = 18;
    const stripY = PAGE_H - 18 - stripH;
    const tabs = [
      { label: `1. Listagem Geral (${activeItems.length})`, w: 220, rgb: [ar, ag, ab] as [number, number, number] },
      { label: `2. Suporte Pedagógico (${suporteItems.length})`, w: 268, rgb: [0.114, 0.306, 0.847] as [number, number, number] },
      { label: `3. Progressão Parcial (${progItems.length})`, w: 268, rgb: [0.427, 0.157, 0.851] as [number, number, number] },
    ];
    let tx = MARGIN_X;
    tabs.forEach((t, idx) => {
      const isAct = idx === activeTab;
      if (isAct) {
        drawRect(tx, stripY, t.w, stripH, t.rgb[0], t.rgb[1], t.rgb[2]);
        drawText(t.label, tx + 10, stripY + 5.5, 7.8, true, 1, 1, 1);
      } else {
        drawRect(tx, stripY, t.w, stripH, 0.92, 0.94, 0.97);
        drawLine(tx, stripY, tx + t.w, stripY, 0.6, 0.78, 0.82, 0.88);
        drawLine(tx, stripY + stripH, tx + t.w, stripY + stripH, 0.6, 0.78, 0.82, 0.88);
        drawLine(tx, stripY, tx, stripY + stripH, 0.6, 0.78, 0.82, 0.88);
        drawLine(tx + t.w, stripY, tx + t.w, stripY + stripH, 0.6, 0.78, 0.82, 0.88);
        drawText(t.label, tx + 10, stripY + 5.5, 7.6, false, 0.35, 0.4, 0.48);
      }
      tx += t.w + 15;
    });
    return stripY;
  };

  // ==================== SECTION 1: GENERAL ROSTER ====================
  bookmarks.push({ title: `Listagem Geral de Alunos (${activeItems.length})`, pageIndex: 0 });

  const startGeneralPage = (isFirstPage: boolean): number => {
    cmds = [];
    const stripY = drawTabStrip(0);
    const bannerH = isFirstPage ? 48 : 32;
    const bannerY = stripY - 4 - bannerH;
    drawRect(MARGIN_X, bannerY, TABLE_W, bannerH, ar, ag, ab);

    if (isFirstPage) {
      drawText('DocEscolar — Controle de Documentação Escolar', MARGIN_X + 14, bannerY + 29, 13.5, true, 1, 1, 1);
      drawText(
        `${titleSubtitle}   |   Gerado em ${generatedLabel}`,
        MARGIN_X + 14,
        bannerY + 12,
        8.2,
        false,
        0.92,
        0.95,
        1
      );
      const summaryText = `Ativos: ${activeItems.length}  |  Completos: ${completeCount}  |  Pendentes: ${pendingCount}`;
      drawText(summaryText, PAGE_W - MARGIN_X - 216, bannerY + 28, 8.2, true, 1, 1, 1);
      const occSummary = `Suporte Pedagógico: ${suporteItems.length}  |  Progressão Parcial: ${progItems.length}`;
      drawText(occSummary, PAGE_W - MARGIN_X - 216, bannerY + 13, 7.8, false, 0.92, 0.95, 1);
    } else {
      drawText(
        `DocEscolar — ${titleSubtitle} (continuação)`,
        MARGIN_X + 14,
        bannerY + 11,
        10,
        true,
        1,
        1,
        1
      );
    }

    const headerY = bannerY - 24;
    drawRect(MARGIN_X, headerY, TABLE_W, 20, 0.91, 0.94, 0.97);
    drawLine(MARGIN_X, headerY, MARGIN_X + TABLE_W, headerY, 0.8, 0.72, 0.78, 0.85);
    drawLine(MARGIN_X, headerY + 20, MARGIN_X + TABLE_W, headerY + 20, 0.8, 0.72, 0.78, 0.85);

    cols.forEach((col, idx) => {
      const x = colX[idx];
      const tx = col.align === 'center' ? x + Math.max(4, (col.w - col.label.length * 4.2) / 2) : x + 5;
      drawText(col.label, tx, headerY + 6.5, 8, true, 0.12, 0.16, 0.24);
    });

    return headerY;
  };

  let curY = startGeneralPage(true);

  const renderDocCell = (
    delivered: boolean,
    optional: boolean,
    applicable: boolean,
    x: number,
    w: number,
    y: number
  ) => {
    if (!applicable) {
      drawText('—', x + w / 2 - 3, y, 8, false, 0.58, 0.62, 0.68);
      return;
    }
    if (delivered) {
      drawText('OK', x + w / 2 - 6, y, 7.8, true, 0.08, 0.5, 0.24);
    } else if (optional) {
      drawText('Opc.', x + w / 2 - 9, y, 7.2, false, 0.5, 0.55, 0.62);
    } else {
      drawText('Pend.', x + w / 2 - 11, y, 7.2, false, 0.72, 0.16, 0.16);
    }
  };

  roster.forEach((item, idx) => {
    const hasSubline = item.isCut || Boolean(item.transferredFromClassName);
    const rowH = hasSubline ? 27 : 19;

    if (curY - rowH < 42) {
      pageStreams.push(cmds.join('\n'));
      curY = startGeneralPage(false);
    }

    const rowBottom = curY - rowH;
    if (item.isCut) {
      drawRect(MARGIN_X, rowBottom, TABLE_W, rowH, 0.98, 0.95, 0.95);
    } else if (idx % 2 === 1) {
      drawRect(MARGIN_X, rowBottom, TABLE_W, rowH, 0.96, 0.97, 0.99);
    }
    drawLine(MARGIN_X, rowBottom, MARGIN_X + TABLE_W, rowBottom, 0.4, 0.85, 0.88, 0.92);

    const s = item.student;
    const progress = getDocumentProgress(s);
    const afterMay = requiresBoletimAnterior(s.enrolledAt);
    const textY = hasSubline ? rowBottom + 15 : rowBottom + 6;

    const occParts: string[] = [];
    if (s.status.suportePedagogico.active) occParts.push('Suporte Ped.');
    if (s.status.progressaoParcial.active) {
      occParts.push(
        s.status.progressaoParcial.subjects
          ? `Prog. Parcial (${s.status.progressaoParcial.subjects})`
          : 'Prog. Parcial'
      );
    }
    if (s.status.transferido.active) {
      occParts.push(
        s.status.transferido.destination ? `Transf: ${s.status.transferido.destination}` : 'Transf.'
      );
    }
    if (s.status.deixouDeFrequentar.active) occParts.push('Deixou freq.');
    const occText = occParts.length > 0 ? truncateText(occParts.join('; '), 28) : '—';

    cols.forEach((col, cIdx) => {
      const x = colX[cIdx];
      if (col.key === 'num') {
        const label = item.diaryNumber !== null ? String(item.diaryNumber) : '—';
        drawText(
          label,
          x + Math.max(4, (col.w - label.length * 4.5) / 2),
          textY,
          8,
          true,
          item.isCut ? 0.5 : 0.12,
          item.isCut ? 0.53 : 0.16,
          item.isCut ? 0.58 : 0.24
        );
      } else if (col.key === 'name') {
        const maxChars = showClassCol ? 38 : 48;
        const nameTxt = truncateText(s.name, maxChars);
        drawText(
          nameTxt,
          x + 5,
          textY,
          8.2,
          !item.isCut,
          item.isCut ? 0.45 : 0.06,
          item.isCut ? 0.48 : 0.09,
          item.isCut ? 0.53 : 0.16
        );
        if (item.isCut) {
          const strikeW = Math.min(col.w - 12, nameTxt.length * 4.4);
          drawLine(x + 5, textY + 2.8, x + 5 + strikeW, textY + 2.8, 0.7, 0.72, 0.14, 0.14);
          const cutNote = truncateText(
            `Cortado em ${formatDateBR(item.cutAt)}${item.movedToClassName ? ` -> ${item.movedToClassName}` : ''}`,
            maxChars + 6
          );
          drawText(cutNote, x + 5, rowBottom + 4.5, 6.8, false, 0.72, 0.12, 0.12);
        } else if (item.transferredFromClassName) {
          const incNote = truncateText(
            `Incluído em ${formatDateBR(item.joinedAt)} (veio de ${item.transferredFromClassName})`,
            maxChars + 6
          );
          drawText(incNote, x + 5, rowBottom + 4.5, 6.8, false, 0.11, 0.3, 0.75);
        }
      } else if (col.key === 'cls') {
        const cls = classMap.get(s.classId);
        drawText(truncateText(cls?.name ?? '—', 12), x + 5, textY, 7.8, false, 0.25, 0.31, 0.4);
      } else if (col.key === 'mat') {
        drawText(formatDateBR(s.enrolledAt), x + 6, textY, 7.6, false, 0.25, 0.31, 0.4);
      } else if (col.key === 'prot') {
        renderDocCell(s.documents.protocoloTransferencia.delivered, false, true, x, col.w, textY);
      } else if (col.key === 'bol') {
        renderDocCell(s.documents.boletimAnterior.delivered, false, afterMay, x, col.w, textY);
      } else if (col.key === 'cert') {
        renderDocCell(s.documents.certidaoNascimento.delivered, false, true, x, col.w, textY);
      } else if (col.key === 'rg') {
        renderDocCell(s.documents.rg.delivered, false, true, x, col.w, textY);
      } else if (col.key === 'cpf') {
        renderDocCell(s.documents.cpf.delivered, false, true, x, col.w, textY);
      } else if (col.key === 'comp') {
        renderDocCell(s.documents.comprovanteResidencia.delivered, false, true, x, col.w, textY);
      } else if (col.key === 'foto') {
        renderDocCell(s.documents.foto.delivered, true, true, x, col.w, textY);
      } else if (col.key === 'hist') {
        renderDocCell(s.documents.historicoEscolar.delivered, false, true, x, col.w, textY);
      } else if (col.key === 'sit') {
        const ratio = item.isCut ? 'Cort.' : `${progress.delivered}/${progress.total}`;
        drawText(
          ratio,
          x + Math.max(4, (col.w - ratio.length * 4.4) / 2),
          textY,
          7.8,
          true,
          item.isCut ? 0.55 : progress.isComplete ? 0.08 : 0.72,
          item.isCut ? 0.55 : progress.isComplete ? 0.5 : 0.32,
          item.isCut ? 0.55 : progress.isComplete ? 0.24 : 0.06
        );
      } else if (col.key === 'occ') {
        drawText(occText, x + 5, textY, 7.4, false, 0.28, 0.33, 0.41);
      }
    });

    curY = rowBottom;
  });

  pageStreams.push(cmds.join('\n'));

  // ==================== SECTION 2: EXCLUSIVE TAB — SUPORTE PEDAGÓGICO ====================
  bookmarks.push({
    title: `Suporte Pedagógico (${suporteItems.length})`,
    pageIndex: pageStreams.length,
  });

  const suporteCols: ColDef[] = [
    { key: 'num', label: 'Nº', w: 32, align: 'center' },
    { key: 'name', label: 'Nome do Aluno', w: 226, align: 'left' },
    { key: 'cls', label: 'Turma / Turno', w: 102, align: 'left' },
    { key: 'mat', label: 'Matrícula', w: 64, align: 'center' },
    { key: 'rec', label: 'Registro Suporte Ped.', w: 96, align: 'center' },
    { key: 'docs', label: 'Docs Obrig.', w: 64, align: 'center' },
    { key: 'obs', label: 'Progressão Parcial / Outras Ocorrências', w: 202, align: 'left' },
  ];
  const suporteColX = computeColX(suporteCols);

  const startSuportePage = (isFirst: boolean): number => {
    cmds = [];
    const stripY = drawTabStrip(1);
    const bannerH = isFirst ? 48 : 32;
    const bannerY = stripY - 4 - bannerH;
    drawRect(MARGIN_X, bannerY, TABLE_W, bannerH, 0.114, 0.306, 0.847);

    if (isFirst) {
      drawText(
        'Aba Exclusiva — Alunos que Necessitam de Suporte Pedagógico',
        MARGIN_X + 14,
        bannerY + 29,
        13,
        true,
        1,
        1,
        1
      );
      drawText(
        `${titleSubtitle}   |   Total nesta aba: ${suporteItems.length} aluno(s)   |   Gerado em ${generatedLabel}`,
        MARGIN_X + 14,
        bannerY + 12,
        8.2,
        false,
        0.92,
        0.95,
        1
      );
    } else {
      drawText(
        `Aba Exclusiva — Suporte Pedagógico · ${titleSubtitle} (continuação)`,
        MARGIN_X + 14,
        bannerY + 11,
        10,
        true,
        1,
        1,
        1
      );
    }

    const headerY = bannerY - 24;
    drawRect(MARGIN_X, headerY, TABLE_W, 20, 0.9, 0.94, 0.99);
    drawLine(MARGIN_X, headerY, MARGIN_X + TABLE_W, headerY, 0.8, 0.65, 0.76, 0.92);
    drawLine(MARGIN_X, headerY + 20, MARGIN_X + TABLE_W, headerY + 20, 0.8, 0.65, 0.76, 0.92);

    suporteCols.forEach((col, idx) => {
      const x = suporteColX[idx];
      const tx = col.align === 'center' ? x + Math.max(4, (col.w - col.label.length * 4.2) / 2) : x + 6;
      drawText(col.label, tx, headerY + 6.5, 8, true, 0.1, 0.2, 0.42);
    });
    return headerY;
  };

  curY = startSuportePage(true);

  if (suporteItems.length === 0) {
    const boxY = curY - 46;
    drawRect(MARGIN_X, boxY, TABLE_W, 38, 0.97, 0.98, 1);
    drawLine(MARGIN_X, boxY, MARGIN_X + TABLE_W, boxY, 0.6, 0.8, 0.86, 0.94);
    drawText(
      'Nenhum aluno marcado como "Aluno que Necessita de Suporte Pedagógico" neste recorte.',
      MARGIN_X + 16,
      boxY + 15,
      9,
      false,
      0.38,
      0.44,
      0.52
    );
  } else {
    suporteItems.forEach((item, idx) => {
      const s = item.student;
      const cls = classMap.get(s.classId);
      const prog = getDocumentProgress(s);
      const otherOcc: string[] = [];
      if (s.status.progressaoParcial.active) {
        otherOcc.push(
          s.status.progressaoParcial.subjects
            ? `Prog. Parcial: ${s.status.progressaoParcial.subjects}`
            : 'Progressão Parcial'
        );
      }
      if (s.status.transferido.active) {
        otherOcc.push(
          s.status.transferido.destination ? `Transf: ${s.status.transferido.destination}` : 'Transferido'
        );
      }
      if (s.status.deixouDeFrequentar.active) otherOcc.push('Deixou de Frequentar');
      const obsLines = otherOcc.length > 0 ? wrapLines(otherOcc.join(' | '), 44, 2) : ['—'];
      const rowH = obsLines.length > 1 ? 27 : 20;

      if (curY - rowH < 42) {
        pageStreams.push(cmds.join('\n'));
        curY = startSuportePage(false);
      }

      const rowBottom = curY - rowH;
      if (idx % 2 === 1) {
        drawRect(MARGIN_X, rowBottom, TABLE_W, rowH, 0.96, 0.97, 1);
      }
      drawLine(MARGIN_X, rowBottom, MARGIN_X + TABLE_W, rowBottom, 0.4, 0.85, 0.88, 0.93);

      const textY = obsLines.length > 1 ? rowBottom + 15 : rowBottom + 6.5;

      const numLabel = item.diaryNumber !== null ? String(item.diaryNumber) : '—';
      drawText(numLabel, suporteColX[0] + Math.max(4, (suporteCols[0].w - numLabel.length * 4.5) / 2), textY, 8.2, true, 0.12, 0.16, 0.24);
      drawText(truncateText(s.name, 45), suporteColX[1] + 6, textY, 8.4, true, 0.06, 0.09, 0.16);
      drawText(
        truncateText(cls ? `${cls.name} (${cls.shift})` : 'Sem turma', 20),
        suporteColX[2] + 6,
        textY,
        8,
        false,
        0.22,
        0.28,
        0.38
      );
      drawText(formatDateBR(s.enrolledAt), suporteColX[3] + 9, textY, 7.8, false, 0.25, 0.31, 0.4);
      drawText(
        formatDateTimeBR(s.status.suportePedagogico.recordedAt),
        suporteColX[4] + 10,
        textY,
        7.6,
        false,
        0.11,
        0.3,
        0.72
      );
      const docRatio = `${prog.delivered}/${prog.total}`;
      drawText(
        docRatio,
        suporteColX[5] + Math.max(4, (suporteCols[5].w - docRatio.length * 4.5) / 2),
        textY,
        8,
        true,
        prog.isComplete ? 0.08 : 0.72,
        prog.isComplete ? 0.5 : 0.32,
        prog.isComplete ? 0.24 : 0.06
      );
      drawText(obsLines[0], suporteColX[6] + 6, textY, 7.8, false, 0.26, 0.31, 0.4);
      if (obsLines.length > 1) {
        drawText(obsLines[1], suporteColX[6] + 6, rowBottom + 5, 7.6, false, 0.26, 0.31, 0.4);
      }

      curY = rowBottom;
    });
  }

  pageStreams.push(cmds.join('\n'));

  // ==================== SECTION 3: EXCLUSIVE TAB — PROGRESSÃO PARCIAL ====================
  bookmarks.push({
    title: `Progressão Parcial (${progItems.length})`,
    pageIndex: pageStreams.length,
  });

  const progCols: ColDef[] = [
    { key: 'num', label: 'Nº', w: 32, align: 'center' },
    { key: 'name', label: 'Nome do Aluno', w: 196, align: 'left' },
    { key: 'cls', label: 'Turma / Turno', w: 96, align: 'left' },
    { key: 'mat', label: 'Matrícula', w: 62, align: 'center' },
    { key: 'subj', label: 'Disciplina(s) em Progressão Parcial', w: 248, align: 'left' },
    { key: 'rec', label: 'Data do Registro', w: 90, align: 'center' },
    { key: 'docs', label: 'Docs Obrig.', w: 62, align: 'center' },
  ];
  const progColX = computeColX(progCols);

  const startProgPage = (isFirst: boolean): number => {
    cmds = [];
    const stripY = drawTabStrip(2);
    const bannerH = isFirst ? 48 : 32;
    const bannerY = stripY - 4 - bannerH;
    drawRect(MARGIN_X, bannerY, TABLE_W, bannerH, 0.427, 0.157, 0.851);

    if (isFirst) {
      drawText(
        'Aba Exclusiva — Alunos em Progressão Parcial',
        MARGIN_X + 14,
        bannerY + 29,
        13,
        true,
        1,
        1,
        1
      );
      drawText(
        `${titleSubtitle}   |   Total nesta aba: ${progItems.length} aluno(s)   |   Gerado em ${generatedLabel}`,
        MARGIN_X + 14,
        bannerY + 12,
        8.2,
        false,
        0.95,
        0.92,
        1
      );
    } else {
      drawText(
        `Aba Exclusiva — Progressão Parcial · ${titleSubtitle} (continuação)`,
        MARGIN_X + 14,
        bannerY + 11,
        10,
        true,
        1,
        1,
        1
      );
    }

    const headerY = bannerY - 24;
    drawRect(MARGIN_X, headerY, TABLE_W, 20, 0.95, 0.93, 0.99);
    drawLine(MARGIN_X, headerY, MARGIN_X + TABLE_W, headerY, 0.8, 0.78, 0.71, 0.92);
    drawLine(MARGIN_X, headerY + 20, MARGIN_X + TABLE_W, headerY + 20, 0.8, 0.78, 0.71, 0.92);

    progCols.forEach((col, idx) => {
      const x = progColX[idx];
      const tx = col.align === 'center' ? x + Math.max(4, (col.w - col.label.length * 4.2) / 2) : x + 6;
      drawText(col.label, tx, headerY + 6.5, 8, true, 0.28, 0.12, 0.52);
    });
    return headerY;
  };

  curY = startProgPage(true);

  if (progItems.length === 0) {
    const boxY = curY - 46;
    drawRect(MARGIN_X, boxY, TABLE_W, 38, 0.98, 0.97, 1);
    drawLine(MARGIN_X, boxY, MARGIN_X + TABLE_W, boxY, 0.6, 0.86, 0.82, 0.95);
    drawText(
      'Nenhum aluno marcado em Progressão Parcial neste recorte.',
      MARGIN_X + 16,
      boxY + 15,
      9,
      false,
      0.38,
      0.44,
      0.52
    );
  } else {
    progItems.forEach((item, idx) => {
      const s = item.student;
      const cls = classMap.get(s.classId);
      const prog = getDocumentProgress(s);
      const rawSubj = s.status.progressaoParcial.subjects?.trim() || '';
      const subjLines = rawSubj ? wrapLines(rawSubj, 50, 2) : ['Disciplina não informada'];
      const rowH = subjLines.length > 1 ? 27 : 20;

      if (curY - rowH < 42) {
        pageStreams.push(cmds.join('\n'));
        curY = startProgPage(false);
      }

      const rowBottom = curY - rowH;
      if (idx % 2 === 1) {
        drawRect(MARGIN_X, rowBottom, TABLE_W, rowH, 0.97, 0.96, 1);
      }
      drawLine(MARGIN_X, rowBottom, MARGIN_X + TABLE_W, rowBottom, 0.4, 0.86, 0.85, 0.93);

      const textY = subjLines.length > 1 ? rowBottom + 15 : rowBottom + 6.5;

      const numLabel = item.diaryNumber !== null ? String(item.diaryNumber) : '—';
      drawText(numLabel, progColX[0] + Math.max(4, (progCols[0].w - numLabel.length * 4.5) / 2), textY, 8.2, true, 0.12, 0.16, 0.24);
      drawText(truncateText(s.name, 39), progColX[1] + 6, textY, 8.4, true, 0.06, 0.09, 0.16);
      drawText(
        truncateText(cls ? `${cls.name} (${cls.shift})` : 'Sem turma', 19),
        progColX[2] + 6,
        textY,
        8,
        false,
        0.22,
        0.28,
        0.38
      );
      drawText(formatDateBR(s.enrolledAt), progColX[3] + 8, textY, 7.8, false, 0.25, 0.31, 0.4);
      drawText(
        subjLines[0],
        progColX[4] + 6,
        textY,
        8.2,
        Boolean(rawSubj),
        rawSubj ? 0.35 : 0.52,
        rawSubj ? 0.13 : 0.56,
        rawSubj ? 0.68 : 0.62
      );
      if (subjLines.length > 1) {
        drawText(subjLines[1], progColX[4] + 6, rowBottom + 5, 8, true, 0.35, 0.13, 0.68);
      }
      drawText(
        formatDateTimeBR(s.status.progressaoParcial.recordedAt),
        progColX[5] + 7,
        textY,
        7.6,
        false,
        0.28,
        0.33,
        0.41
      );
      const docRatio = `${prog.delivered}/${prog.total}`;
      drawText(
        docRatio,
        progColX[6] + Math.max(4, (progCols[6].w - docRatio.length * 4.5) / 2),
        textY,
        8,
        true,
        prog.isComplete ? 0.08 : 0.72,
        prog.isComplete ? 0.5 : 0.32,
        prog.isComplete ? 0.24 : 0.06
      );

      curY = rowBottom;
    });
  }

  pageStreams.push(cmds.join('\n'));

  // Stamp footer & page numbers onto every page
  const totalPages = pageStreams.length;
  const finalizedStreams = pageStreams.map((stream, pIdx) => {
    const footer: string[] = [stream];
    footer.push(
      `0.5 w 0.82 0.85 0.90 RG ${MARGIN_X} 32 m ${MARGIN_X + TABLE_W} 32 l S`
    );
    footer.push(
      `BT /F1 7.2 Tf 0.42 0.47 0.55 rg 1 0 0 1 ${MARGIN_X} 20 Tm ${encodeWinAnsiPdfLiteral('*Foto 3x4 é opcional e não gera pendência documental. Inclui abas exclusivas de Suporte Pedagógico e Progressão Parcial.')} Tj ET`
    );
    const pageLabel = `Página ${pIdx + 1} de ${totalPages}`;
    footer.push(
      `BT /F2 7.5 Tf 0.30 0.35 0.44 rg 1 0 0 1 ${PAGE_W - MARGIN_X - 66} 20 Tm ${encodeWinAnsiPdfLiteral(pageLabel)} Tj ET`
    );
    return footer.join('\n');
  });

  return assemblePdfBinary(finalizedStreams, PAGE_W, PAGE_H, bookmarks);
}

export async function exportToPDF(
  options: PdfExportOptions
): Promise<import('./downloadFile').SaveFileResult> {
  const bytes = buildPdfDocumentBytes(options);
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const safeScope = options.scopeLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');
  const filename = `docescolar-${safeScope || 'relatorio'}-${stamp}.pdf`;

  // Salva com a janelinha de escolher onde (no .exe). Antes usava
  // download direto por link, que dentro do .exe não pergunta onde salvar.
  const { saveFile } = await import('./downloadFile');
  return saveFile({
    filename,
    data: bytes,
    title: 'Salvar PDF do DocEscolar',
    filterName: 'Arquivo PDF',
    extensions: ['pdf'],
  });
}

