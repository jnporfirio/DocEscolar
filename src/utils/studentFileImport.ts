
import { sanitizeStudentName } from './schoolRules';

export interface StudentFileImportResult {
  names: string[];
  sourceLabel: string;
  fileName: string;
  warnings: string[];
}

export const ACCEPTED_STUDENT_IMPORT_EXTENSIONS =
  '.xlsx,.xls,.csv,.ods,.docx,.doc,.rtf,.txt,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,text/csv,text/plain';

export const MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PDF_PAGES = 100;
export const MAX_IMPORT_ROWS = 10000;
export const MAX_EXTRACTED_NAMES = 5000;

const HEADER_NAME_PATTERNS = [
  /^nome(\s+completo)?(\s+do\s+aluno|\s+da\s+aluna|\s+do\s+estudante|\s+do\s+discente)?$/,
  /^alun[oa]s?$/,
  /^estudantes?$/,
  /^discentes?$/,
  /^nome\s*\/\s*alun[oa]$/,
];

const IGNORE_EXACT_NORMALIZED = new Set([
  'nome',
  'nome completo',
  'nome do aluno',
  'nome da aluna',
  'nome do estudante',
  'aluno',
  'aluna',
  'alunos',
  'estudante',
  'estudantes',
  'discente',
  'turma',
  'turno',
  'serie',
  'ano',
  'ano letivo',
  'matricula',
  'data',
  'data matricula',
  'data de matricula',
  'inclusao',
  'inclusao na turma',
  'situacao',
  'status',
  'ocorrencias',
  'observacoes',
  'observacao',
  'assinatura',
  'responsavel',
  'telefone',
  'celular',
  'cpf',
  'rg',
  'endereco',
  'sexo',
  'genero',
  'nascimento',
  'data de nascimento',
  'numero',
  'n',
  'no',
  'n diario',
  'diario',
  'docs',
  'docs obrig',
  'documentos',
  'documentacao',
  'pendente',
  'completo',
  'entregue',
  'sim',
  'nao',
  'ok',
  'ativo',
  'ativa',
  'cortado',
  'cortada',
  'transferido',
  'transferida',
  'deixou de frequentar',
  'suporte pedagogico',
  'progressao parcial',
  'especial',
  'pcd',
  'manha',
  'tarde',
  'noite',
  'integral',
  'total',
  'subtotal',
  'geral',
  'listagem',
  'listagem geral',
  'relacao de alunos',
  'lista de alunos',
  'lista de chamada',
  'protocolo de transferencia',
  'boletim escolar',
  'certidao de nascimento',
  'comprovante de residencia',
  'foto 3x4',
  'historico escolar',
  'opcional',
  'nao exigido',
  'sem turma',
  'nenhum aluno',
]);

const IGNORE_CONTAINS_NORMALIZED = [
  'docescolar',
  'controle de documentacao',
  'listagem geral de alunos',
  'aba exclusiva',
  'alunos que necessitam de suporte',
  'alunos em progressao parcial',
  'foto 3x4 e opcional',
  'inclui abas exclusivas',
  'pagina ',
  'pag. ',
  'total de alunos',
  'ativos na listagem',
  'gerado em',
  'emitido em',
  'impresso em',
  'secretaria escolar',
  'secretaria municipal',
  'secretaria estadual',
  'secretaria de educacao',
  'ministerio da educacao',
  'governo do estado',
  'prefeitura municipal',
  'escola estadual',
  'escola municipal',
  'colegio estadual',
  'colegio municipal',
  'centro de ensino',
  'unidade escolar',
  'diretor(',
  'diretora',
  'coordenacao',
  'assinatura do',
  'assinatura da',
  'nenhum aluno com ',
  'nenhum aluno em ',
  'disciplina(s) em progressao',
  'registro suporte',
  'data do registro',
  'documentacao obrigatoria',
  'protocolo de transferencia',
  'comprovante de residencia',
  'certidao de nascimento',
  'historico escolar',
  'boletim escolar',
  'cortado da turma',
  'http://',
  'https://',
  'www.',
];

/**
 * Palavras e frases típicas de título/cabeçalho de documento escolar
 * (ex.: "Relação dos alunos matriculados por turma", "7º ano A - Manhã").
 * Nomes de pessoas nunca contêm essas palavras, então é seguro ignorar
 * qualquer linha que as contenha. A comparação usa a linha normalizada
 * (sem acento, minúscula) e palavras inteiras, para não confundir com
 * nomes parecidos (ex.: "Mariano" não é "ano").
 */
const TITLE_PHRASES_NORMALIZED = [
  'lista de alunos',
  'relacao de alunos',
  'relacao dos alunos',
  'relacao dos matriculados',
  'alunos matriculados',
  'alunas matriculadas',
  'nome do aluno',
  'nome da aluna',
  'nome completo',
  'ano letivo',
  'documentacao obrigatoria',
  'lista de chamada',
  'controle de documentacao',
  'secretaria escolar',
  'secretaria municipal',
  'secretaria estadual',
  'secretaria de educacao',
  'escola estadual',
  'escola municipal',
  'colegio estadual',
  'colegio municipal',
  'ensino fundamental',
  'ensino medio',
  'ensino infantil',
  'alunos da turma',
  'alunos por turma',
  'turma da manha',
  'turma da tarde',
  'turma da noite',
];

const TITLE_WORDS_NORMALIZED = new Set([
  'relacao',
  'relacoes',
  'matriculado',
  'matriculados',
  'matriculada',
  'matriculadas',
  'turma',
  'turmas',
  'escola',
  'escolas',
  'colegio',
  'colegios',
  'aluno',
  'alunos',
  'aluna',
  'alunas',
  'documentacao',
  'secretaria',
  'ensino',
  'serie',
  'series',
  'turno',
  'turnos',
  'chamada',
  'cabecalho',
  'titulo',
  'lista',
  'listagem',
  'relatorio',
  'diretor',
  'diretora',
  'coordenador',
  'coordenadora',
  'coordenacao',
  'professor',
  'professora',
  'ano',
]);

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanCandidateRaw(raw: string): string {
  let s = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\u00A0/g, ' ')
    .trim();

  // Strip trailing status markers or dates commonly glued onto PDF/Word rows
  s = s.replace(/\s+\d{1,2}\/\d{1,2}\/\d{2,4}.*$/, '');
  s = s.replace(/\s+\d{3}\.\d{3}\.\d{3}-\d{2}.*$/, '');
  s = s.replace(/\s+\d+\/\d+\s*(\(\d+%\))?.*$/, '');
  s = s.replace(/\s+\(\s*(transferido|cortado|ativo|pendente|completo).*$/i, '');

  // Use app-standard cleaner (removes leading numbering like "1 - ", "01.", bullets "•", etc.)
  s = sanitizeStudentName(s);

  // Strip stray surrounding quotes or trailing separators
  s = s.replace(/^["'“”‘’|;,:\-–—]+/, '').replace(/["'“”‘’|;,:\-–—]+$/, '').trim();
  return s;
}

export function looksLikeStudentName(raw: string, allowSingleWord = false): boolean {
  const cleaned = cleanCandidateRaw(raw);
  if (!cleaned || cleaned.length < 3 || cleaned.length > 60) return false;
  // Linha que termina com ":" é rótulo, não nome (ex.: "Turma:", "Alunos:")
  if (raw.trim().endsWith(':')) return false;

  const norm = stripAccents(cleaned);
  if (!norm) return false;
  if (IGNORE_EXACT_NORMALIZED.has(norm)) return false;

  // Títulos e cabeçalhos do documento (ex.: "Relação dos alunos
  // matriculados por turma", "7º ano A - Manhã") não são alunos.
  if (isTitleLine(cleaned, norm)) return false;

  for (const phrase of IGNORE_CONTAINS_NORMALIZED) {
    if (norm.includes(phrase)) return false;
  }

  // Reject emails, URLs, pure numbers, dates, percentages, CPFs, phone numbers
  if (/@/.test(cleaned)) return false;
  if (/^\d[\d\s./\-:%()]*$/.test(cleaned)) return false;
  if (/\d{2}\/\d{2}\/\d{2,4}/.test(cleaned)) return false;
  if (/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(cleaned)) return false;
  if (/^\(\d{2}\)\s*\d{4,5}-?\d{4}$/.test(cleaned)) return false;
  if (/\b\d{4,5}[-.\s]?\d{4}\b/.test(cleaned)) return false;
  if (/^turma\s+/i.test(norm) || /^ano\s+letivo/i.test(norm) || /^turno\s*:/i.test(norm)) {
    return false;
  }

  // Must be overwhelmingly letters + spaces + name punctuation (apostrophe, hyphen, dot)
  const letters = cleaned.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || [];
  const digits = cleaned.match(/\d/g) || [];
  if (letters.length < 3) return false;
  if (digits.length > 0) return false;
  if (letters.length / cleaned.replace(/\s+/g, '').length < 0.8) return false;

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length > 10) return false;
  if (!allowSingleWord && words.length < 2) return false;

  // Reject single-letter noise like "A B"
  const meaningfulWords = words.filter((w) => w.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '').length >= 2);
  if (!allowSingleWord && meaningfulWords.length < 2) return false;

  return true;
}

/**
 * Diz se uma linha parece título ou cabeçalho de documento escolar
 * (e não nome de aluno). Recebe a linha já limpa e normalizada.
 * Regras: contém palavra/frase típica de título; termina com ":";
 * ou traz número junto de ano/série/turma/turno (ex.: "7º ano A").
 */
function isTitleLine(cleaned: string, norm: string): boolean {
  if (!cleaned || !norm) return false;
  for (const phrase of TITLE_PHRASES_NORMALIZED) {
    if (norm.includes(phrase)) return true;
  }
  const words = norm
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z]/g, ''))
    .filter(Boolean);
  for (const w of words) {
    if (TITLE_WORDS_NORMALIZED.has(w)) return true;
  }
  // Rótulo com ":" no meio (ex.: "Nome: Ana Souza", "Turma: 7º ano A")
  const colonIdx = norm.indexOf(':');
  if (colonIdx > 0) {
    const beforeWords = norm
      .slice(0, colonIdx)
      .split(/\s+/)
      .map((w) => w.replace(/[^a-z]/g, ''))
      .filter(Boolean);
    if (
      beforeWords.length > 0 &&
      beforeWords.length <= 3 &&
      beforeWords.some((w) => TITLE_WORDS_NORMALIZED.has(w) || w === 'nome')
    ) {
      return true;
    }
  }
  // Referência a turma/ano/série com número (ex.: "7º ano", "1ª série", "Turma 7A")
  if (/\d/.test(cleaned) && /\b(ano|serie|turma|turno)\b/.test(norm)) return true;
  return false;
}

/** Versão pública: recebe a linha como veio do arquivo. */
export function isTitleOrHeaderLine(raw: string): boolean {
  // A limpeza tira o ":" do fim, então o rótulo é testado na linha original.
  if (raw.trim().endsWith(':')) return true;
  const cleaned = cleanCandidateRaw(raw);
  if (!cleaned) return false;
  return isTitleLine(cleaned, stripAccents(cleaned));
}

/** Contador de linhas ignoradas por parecerem título/cabeçalho. */
export interface ImportExtractionStats {
  ignoredTitleLines: number;
  /** Evita contar a mesma linha duas vezes quando ela é varrida de novo. */
  seenTitleKeys: Set<string>;
}

export function createImportExtractionStats(): ImportExtractionStats {
  return { ignoredTitleLines: 0, seenTitleKeys: new Set<string>() };
}

function noteIgnoredTitle(raw: string, stats?: ImportExtractionStats): void {
  if (!stats) return;
  const cleaned = cleanCandidateRaw(raw);
  if (!cleaned) return;
  if (!isTitleLine(cleaned, stripAccents(cleaned))) return;
  const key = stripAccents(cleaned);
  if (stats.seenTitleKeys.has(key)) return;
  stats.seenTitleKeys.add(key);
  stats.ignoredTitleLines += 1;
}

/** Aviso em português simples para mostrar na revisão antes de importar. */
export function ignoredTitlesWarning(stats: ImportExtractionStats): string | null {
  const n = stats.ignoredTitleLines;
  if (n <= 0) return null;
  return n === 1
    ? '1 linha ignorada por parecer título ou cabeçalho do documento (ex.: nome da escola, turma ou "relação de alunos").'
    : `${n} linhas ignoradas por parecerem título ou cabeçalho do documento (ex.: nome da escola, turma ou "relação de alunos").`;
}

function dedupeNames(names: string[], warnings?: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    const cleaned = cleanCandidateRaw(name);
    if (!cleaned) continue;
    const key = stripAccents(cleaned);
    if (!key || seen.has(key)) continue;
    if (out.length >= MAX_EXTRACTED_NAMES) {
      if (warnings && !warnings.some((w) => w.includes('limite de'))) {
        warnings.push(
          `A lista foi limitada a ${MAX_EXTRACTED_NAMES} nomes por importação para manter o aplicativo rápido.`
        );
      }
      break;
    }
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

/**
 * Extracts student names from a 2D table (Excel sheet, Word table, or tabular PDF).
 * Automatically finds the "Nome" / "Aluno" header column if present; otherwise scores columns.
 */
export function extractNamesFromTable(
  rows: string[][],
  stats?: ImportExtractionStats
): string[] {
  if (!rows || rows.length === 0) return [];

  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
  if (maxCols === 0) return [];

  // 1. Search the first 15 rows for an explicit student-name column header
  let headerRowIdx = -1;
  let nameColIdx = -1;
  const headerScanLimit = Math.min(rows.length, 15);
  for (let r = 0; r < headerScanLimit; r++) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length; c++) {
      const norm = stripAccents(String(row[c] ?? ''));
      if (!norm) continue;
      if (HEADER_NAME_PATTERNS.some((re) => re.test(norm))) {
        headerRowIdx = r;
        nameColIdx = c;
        break;
      }
    }
    if (headerRowIdx >= 0) break;
  }

  if (headerRowIdx >= 0 && nameColIdx >= 0) {
    const collected: string[] = [];
    for (let r = headerRowIdx + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const rowTextNorm = stripAccents(row.join(' '));
      // Stop if we entered an exclusive summary section in a re-imported DocEscolar report
      if (rowTextNorm.includes('aba exclusiva')) break;

      const cell = String(row[nameColIdx] ?? '');
      if (looksLikeStudentName(cell, false)) {
        collected.push(cleanCandidateRaw(cell));
      } else if (maxCols === 1 && looksLikeStudentName(cell, true)) {
        collected.push(cleanCandidateRaw(cell));
      } else {
        noteIgnoredTitle(cell, stats);
      }
    }
    if (collected.length > 0) return dedupeNames(collected);
  }

  // 2. No explicit header found — score each column by how many student names it holds
  let bestCol = -1;
  let bestStrictScore = 0;
  for (let c = 0; c < maxCols; c++) {
    let score = 0;
    for (let r = 0; r < rows.length; r++) {
      const cell = String(rows[r]?.[c] ?? '');
      if (looksLikeStudentName(cell, false)) score++;
    }
    if (score > bestStrictScore) {
      bestStrictScore = score;
      bestCol = c;
    }
  }

  if (bestCol >= 0 && bestStrictScore > 0) {
    const collected: string[] = [];
    for (let r = 0; r < rows.length; r++) {
      const cell = String(rows[r]?.[bestCol] ?? '');
      if (looksLikeStudentName(cell, false)) {
        collected.push(cleanCandidateRaw(cell));
      } else {
        noteIgnoredTitle(cell, stats);
      }
    }
    return dedupeNames(collected);
  }

  // 3. Fallback for simple single-column lists with single-word names
  if (maxCols <= 2) {
    const collected: string[] = [];
    for (const row of rows) {
      let foundInRow = false;
      for (const cell of row) {
        if (looksLikeStudentName(String(cell ?? ''), true)) {
          collected.push(cleanCandidateRaw(String(cell ?? '')));
          foundInRow = true;
          break;
        }
      }
      if (!foundInRow) {
        for (const cell of row) noteIgnoredTitle(String(cell ?? ''), stats);
      }
    }
    return dedupeNames(collected);
  }

  return [];
}

/**
 * Extracts student names from free-form text lines (Word paragraphs, PDF lines, TXT/RTF).
 */
export function extractNamesFromLines(
  lines: string[],
  stats?: ImportExtractionStats
): string[] {
  if (!lines || lines.length === 0) return [];

  // First check if lines are delimited tabular rows (tabs, pipes, semicolons, or wide spaces)
  const splitRows = lines
    .map((line) => line.replace(/\r/g, '').trim())
    .filter(Boolean)
    .map((line) => {
      if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
      if (line.includes('|')) return line.split('|').map((c) => c.trim());
      if (line.includes(';')) return line.split(';').map((c) => c.trim());
      if (/\s{2,}/.test(line)) return line.split(/\s{2,}/).map((c) => c.trim());
      return [line];
    });

  const multiColCount = splitRows.filter((r) => r.length >= 2).length;
  if (multiColCount >= 2) {
    const tableNames = extractNamesFromTable(splitRows, stats);
    if (tableNames.length > 0) return tableNames;
  }

  // Otherwise scan line by line
  const strictNames: string[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const norm = stripAccents(line);
    if (norm.includes('aba exclusiva')) break;

    if (looksLikeStudentName(line, false)) {
      strictNames.push(cleanCandidateRaw(line));
      continue;
    }
    if (/\s{2,}|\t|\||;/.test(line)) {
      // Try individual segments on this line
      const parts = line.split(/\s{2,}|\t|\||;/);
      let found = false;
      for (const part of parts) {
        if (looksLikeStudentName(part, false)) {
          strictNames.push(cleanCandidateRaw(part));
          found = true;
          break;
        }
      }
      if (found) continue;
    }
    noteIgnoredTitle(line, stats);
  }

  if (strictNames.length > 0) return dedupeNames(strictNames);

  // Relaxed single-word fallback for very simple plain-text lists
  // (títulos já foram contados na varredura acima; não contar de novo)
  const relaxed: string[] = [];
  for (const rawLine of lines) {
    if (looksLikeStudentName(rawLine, true)) {
      relaxed.push(cleanCandidateRaw(rawLine));
    }
  }
  return dedupeNames(relaxed);
}

/* ===========================
 * Native ZIP Reader (for .docx)
 * =========================== */

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressed as BufferSource);
    writer.close();
    const out = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(out);
  }
  throw new Error('Navegador sem suporte a descompressão nativa (DecompressionStream).');
}

async function inflateZlibBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'undefined') {
    try {
      const ds = new DecompressionStream('deflate');
      const writer = ds.writable.getWriter();
      writer.write(compressed as BufferSource);
      writer.close();
      const out = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(out);
    } catch {
      // Some PDFs omit the 2-byte zlib header; try raw deflate
      return inflateRawBytes(compressed);
    }
  }
  throw new Error('Navegador sem suporte a descompressão nativa (DecompressionStream).');
}

export async function readZipEntryText(
  buffer: ArrayBuffer,
  targetPath: string
): Promise<string | null> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minPos = Math.max(0, bytes.length - 65558);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const cdEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const wanted = targetPath.toLowerCase();

  for (let i = 0; i < cdEntries; i++) {
    if (cdOffset + 46 > bytes.length || view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const entryName = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (entryName.toLowerCase() !== wanted) continue;

    if (
      localHeaderOffset + 30 > bytes.length ||
      view.getUint32(localHeaderOffset, true) !== 0x04034b50
    ) {
      return null;
    }
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compData = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      return decoder.decode(compData);
    }
    if (method === 8) {
      const raw = await inflateRawBytes(compData);
      return decoder.decode(raw);
    }
    return null;
  }

  return null;
}

/* ===========================
 * Word (.docx / .rtf / .doc) Parser
 * =========================== */

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function parseDocxXml(xml: string): { tables: string[][][]; paragraphs: string[] } {
  const tables: string[][][] = [];
  const paragraphs: string[] = [];

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'application/xml');
    const getTextFromNode = (node: Element): string => {
      const texts: string[] = [];
      const walk = (el: Element) => {
        for (let i = 0; i < el.childNodes.length; i++) {
          const child = el.childNodes[i];
          if (child.nodeType === 1) {
            const cEl = child as Element;
            const local = cEl.localName || cEl.tagName.replace(/^.*:/, '');
            if (local === 't') {
              texts.push(cEl.textContent || '');
            } else if (local === 'tab') {
              texts.push('\t');
            } else if (local === 'br' || local === 'cr') {
              texts.push('\n');
            } else {
              walk(cEl);
            }
          }
        }
      };
      walk(node);
      return texts.join('').trim();
    };

    const tblEls = Array.from(doc.getElementsByTagName('*')).filter(
      (el) => (el.localName || el.tagName.replace(/^.*:/, '')) === 'tbl'
    );
    for (const tbl of tblEls) {
      const rows: string[][] = [];
      const trEls = Array.from(tbl.children).filter(
        (el) => (el.localName || el.tagName.replace(/^.*:/, '')) === 'tr'
      );
      for (const tr of trEls) {
        const tcEls = Array.from(tr.children).filter(
          (el) => (el.localName || el.tagName.replace(/^.*:/, '')) === 'tc'
        );
        const cells = tcEls.map((tc) => {
          const ps = Array.from(tc.children).filter(
            (el) => (el.localName || el.tagName.replace(/^.*:/, '')) === 'p'
          );
          return ps.map(getTextFromNode).filter(Boolean).join(' ');
        });
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length > 0) tables.push(rows);
    }

    const pEls = Array.from(doc.getElementsByTagName('*')).filter(
      (el) => (el.localName || el.tagName.replace(/^.*:/, '')) === 'p'
    );
    for (const p of pEls) {
      const txt = getTextFromNode(p);
      if (txt) {
        for (const sub of txt.split('\n')) {
          if (sub.trim()) paragraphs.push(sub.trim());
        }
      }
    }
    return { tables, paragraphs };
  }

  // Regex fallback (used in Node/tsx environments without DOMParser)
  const extractRuns = (fragment: string): string => {
    const out: string[] = [];
    const re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(fragment)) !== null) {
      if (m[1] !== undefined) out.push(decodeXmlEntities(m[1]));
      else if (m[0].includes('tab')) out.push('\t');
      else out.push('\n');
    }
    return out.join('').trim();
  };

  const tblRe = /<w:tbl\b[\s\S]*?<\/w:tbl>/g;
  let tm: RegExpExecArray | null;
  while ((tm = tblRe.exec(xml)) !== null) {
    const rows: string[][] = [];
    const trRe = /<w:tr\b[\s\S]*?<\/w:tr>/g;
    let rm: RegExpExecArray | null;
    while ((rm = trRe.exec(tm[0])) !== null) {
      const cells: string[] = [];
      const tcRe = /<w:tc\b[\s\S]*?<\/w:tc>/g;
      let cm: RegExpExecArray | null;
      while ((cm = tcRe.exec(rm[0])) !== null) {
        cells.push(extractRuns(cm[0]).replace(/\n+/g, ' ').trim());
      }
      if (cells.some(Boolean)) rows.push(cells);
    }
    if (rows.length > 0) tables.push(rows);
  }

  const pRe = /<w:p\b[\s\S]*?<\/w:p>/g;
  let pm: RegExpExecArray | null;
  while ((pm = pRe.exec(xml)) !== null) {
    const txt = extractRuns(pm[0]);
    if (txt) {
      for (const sub of txt.split('\n')) {
        if (sub.trim()) paragraphs.push(sub.trim());
      }
    }
  }
  return { tables, paragraphs };
}

function parseRtfText(rtf: string): string[] {
  // Remove header groups like fonttbl, colortbl, stylesheet, info
  let cleaned = rtf.replace(
    /\{\\\*?(?:fonttbl|colortbl|stylesheet|info|pict|header|footer|object)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g,
    ' '
  );
  // Decode Unicode \uN? escapes
  cleaned = cleaned.replace(/\\u(-?\d+)\??/g, (_, code) => {
    const n = Number(code);
    return String.fromCharCode(n < 0 ? n + 65536 : n);
  });
  // Decode WinAnsi hex \'xx escapes
  cleaned = cleaned.replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => {
    const code = parseInt(hex, 16);
    return String.fromCharCode(code);
  });
  // Convert paragraph/row breaks and cell separators
  cleaned = cleaned
    .replace(/\\(?:par|line|row)\b\s?/g, '\n')
    .replace(/\\(?:cell|tab)\b\s?/g, '\t')
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '');

  return cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

function decodeHtmlTableOrText(html: string, stats?: ImportExtractionStats): string[] {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  // Check HTML tables
  const rowMatches = withoutScripts.match(/<tr\b[\s\S]*?<\/tr>/gi);
  if (rowMatches && rowMatches.length >= 2) {
    const rows = rowMatches.map((tr) => {
      const cells = tr.match(/<t[dh]\b[\s\S]*?<\/t[dh]>/gi) || [];
      return cells.map((c) =>
        decodeXmlEntities(c.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
      );
    });
    const fromTable = extractNamesFromTable(rows, stats);
    if (fromTable.length > 0) return fromTable;
  }

  const lines = withoutScripts
    .replace(/<(?:br|\/p|\/div|\/li|\/tr)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .split(/\r?\n/)
    .map((l) => decodeXmlEntities(l).replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return extractNamesFromLines(lines, stats);
}

async function extractFromWordBuffer(
  buffer: ArrayBuffer,
  ext: string
): Promise<{ names: string[]; warnings: string[] }> {
  const warnings: string[] = [];
  const stats = createImportExtractionStats();
  const bytes = new Uint8Array(buffer);
  // Anexa o aviso de títulos ignorados (se houver) antes de devolver.
  const finish = (names: string[]): { names: string[]; warnings: string[] } => {
    const titleWarning = ignoredTitlesWarning(stats);
    if (titleWarning) warnings.push(titleWarning);
    return { names: dedupeNames(names, warnings), warnings };
  };

  // Check if ZIP (.docx) by PK magic header
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const docXml = await readZipEntryText(buffer, 'word/document.xml');
    if (!docXml) {
      throw new Error('Não foi possível ler o conteúdo interno deste arquivo .docx.');
    }
    const { tables, paragraphs } = parseDocxXml(docXml);
    const collected: string[] = [];
    for (const tbl of tables) {
      const capped = tbl.length > MAX_IMPORT_ROWS ? tbl.slice(0, MAX_IMPORT_ROWS) : tbl;
      if (tbl.length > MAX_IMPORT_ROWS) {
        warnings.push(`Tabela extensa limitada às primeiras ${MAX_IMPORT_ROWS} linhas.`);
      }
      collected.push(...extractNamesFromTable(capped, stats));
    }
    if (collected.length > 0) {
      return finish(collected);
    }
    const cappedParagraphs =
      paragraphs.length > MAX_IMPORT_ROWS ? paragraphs.slice(0, MAX_IMPORT_ROWS) : paragraphs;
    if (paragraphs.length > MAX_IMPORT_ROWS) {
      warnings.push(`Documento extenso limitado aos primeiros ${MAX_IMPORT_ROWS} parágrafos.`);
    }
    return finish(extractNamesFromLines(cappedParagraphs, stats));
  }

  // Try text sniff for RTF or HTML-disguised .doc files (common in school systems)
  const headText = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 512)));
  if (ext === 'rtf' || headText.trimStart().startsWith('{\\rtf')) {
    const rtf = new TextDecoder('latin1').decode(bytes);
    const lines = parseRtfText(rtf).slice(0, MAX_IMPORT_ROWS);
    return finish(extractNamesFromLines(lines, stats));
  }
  if (/<html|<table|<body/i.test(headText)) {
    const utf8 = new TextDecoder('utf-8').decode(bytes);
    const htmlStr = utf8.includes('\uFFFD') ? new TextDecoder('latin1').decode(bytes) : utf8;
    return finish(decodeHtmlTableOrText(htmlStr, stats));
  }

  // Legacy binary .doc (OLE Compound Document) best-effort text extraction
  if (ext === 'doc') {
    const latin = new TextDecoder('latin1').decode(bytes);
    const candidateLines: string[] = [];
    // Extract UTF-16LE runs (Word stores Portuguese accented text in UTF-16LE)
    let current = '';
    for (let i = 0; i + 1 < bytes.length && candidateLines.length < MAX_IMPORT_ROWS; i += 2) {
      const code = bytes[i] | (bytes[i + 1] << 8);
      const isReadable =
        (code >= 0x20 && code <= 0x7e) || (code >= 0xc0 && code <= 0xff) || code === 0x09;
      if (isReadable) {
        current += String.fromCharCode(code);
      } else {
        if (current.trim().length >= 5) candidateLines.push(current.trim());
        current = '';
      }
    }
    if (current.trim().length >= 5 && candidateLines.length < MAX_IMPORT_ROWS) {
      candidateLines.push(current.trim());
    }

    // Also scan ASCII/Latin-1 runs
    const latinMatches = latin.match(/[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ\s'.,-]{4,90}/g) || [];
    for (const m of latinMatches) {
      if (candidateLines.length >= MAX_IMPORT_ROWS) break;
      candidateLines.push(m.trim());
    }

    const names = extractNamesFromLines(candidateLines, stats);
    if (names.length === 0) {
      warnings.push(
        'Arquivos .doc muito antigos (Word 97-2003) podem estar em formato binário fechado. Se nenhum nome aparecer, abra no Word e salve como .docx.'
      );
    } else {
      warnings.push(
        'Arquivo .doc antigo lido em modo compatibilidade. Confira a lista antes de confirmar ou salve como .docx para melhor precisão.'
      );
    }
    return finish(names);
  }

  // Plain text (.txt)
  let text = new TextDecoder('utf-8').decode(bytes);
  if (text.includes('\uFFFD')) {
    text = new TextDecoder('latin1').decode(bytes);
  }
  const rawLines = text.split(/\r?\n/);
  const cappedLines = rawLines.length > MAX_IMPORT_ROWS ? rawLines.slice(0, MAX_IMPORT_ROWS) : rawLines;
  if (rawLines.length > MAX_IMPORT_ROWS) {
    warnings.push(`Arquivo de texto limitado às primeiras ${MAX_IMPORT_ROWS} linhas.`);
  }
  return finish(extractNamesFromLines(cappedLines, stats));
}

/* ===========================
 * Excel (.xlsx / .xls / .csv / .ods) Parser
 * =========================== */

async function extractFromExcelBuffer(
  buffer: ArrayBuffer,
  ext: string
): Promise<{ names: string[]; warnings: string[] }> {
  const warnings: string[] = [];
  const stats = createImportExtractionStats();
  const XLSX = await import('xlsx');

  let workbook: import('xlsx').WorkBook;
  if (ext === 'csv') {
    const bytes = new Uint8Array(buffer);
    let text = new TextDecoder('utf-8').decode(bytes);
    if (text.includes('\uFFFD')) {
      text = new TextDecoder('latin1').decode(bytes);
    }
    workbook = XLSX.read(text, { type: 'string' });
  } else {
    workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    return { names: [], warnings: ['A planilha não contém abas legíveis.'] };
  }

  // Prefer 'Geral' or 'Alunos' sheet if present; otherwise try sheets in order until names are found
  const preferredOrder = [...workbook.SheetNames].sort((a, b) => {
    const na = stripAccents(a);
    const nb = stripAccents(b);
    const score = (s: string) =>
      s === 'geral' || s.includes('aluno') || s.includes('lista') ? 0 : 1;
    return score(na) - score(nb);
  });

  for (const sheetName of preferredOrder) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
    });
    const cappedRows = rows.length > MAX_IMPORT_ROWS ? rows.slice(0, MAX_IMPORT_ROWS) : rows;
    if (rows.length > MAX_IMPORT_ROWS) {
      warnings.push(
        `A aba "${sheetName}" tinha ${rows.length} linhas e foi limitada às primeiras ${MAX_IMPORT_ROWS} linhas.`
      );
    }
    const strRows = cappedRows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : []));
    const names = dedupeNames(extractNamesFromTable(strRows, stats), warnings);
    if (names.length > 0) {
      if (workbook.SheetNames.length > 1) {
        warnings.push(`Nomes extraídos da aba "${sheetName}".`);
      }
      const titleWarning = ignoredTitlesWarning(stats);
      if (titleWarning) warnings.push(titleWarning);
      return { names, warnings };
    }
  }

  const titleWarning = ignoredTitlesWarning(stats);
  if (titleWarning) warnings.push(titleWarning);
  return { names: [], warnings };
}

/* ===========================
 * PDF (.pdf) Parser (pdfjs-dist + Native Offline Fallback)
 * =========================== */

const WINANSI_MAP: Record<number, number> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178,
};

function decodeWinAnsiByte(code: number): string {
  const mapped = WINANSI_MAP[code] ?? code;
  return String.fromCharCode(mapped);
}

function decodePdfLiteralString(src: string): string {
  let out = '';
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length) {
      const next = src[i + 1];
      if (next >= '0' && next <= '7') {
        let oct = next;
        let step = 1;
        if (i + 2 < src.length && src[i + 2] >= '0' && src[i + 2] <= '7') {
          oct += src[i + 2];
          step = 2;
          if (i + 3 < src.length && src[i + 3] >= '0' && src[i + 3] <= '7') {
            oct += src[i + 3];
            step = 3;
          }
        }
        out += decodeWinAnsiByte(parseInt(oct, 8));
        i += step;
      } else {
        if (next === 'n') out += '\n';
        else if (next === 'r') out += '\r';
        else if (next === 't') out += '\t';
        else if (next === '(' || next === ')' || next === '\\') out += next;
        else if (next === '\n' || next === '\r') {
          // line continuation
        } else out += next;
        i += 1;
      }
    } else {
      out += decodeWinAnsiByte(ch.charCodeAt(0) & 0xff);
    }
  }
  return out;
}

function decodeHexToUtf16OrLatin(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length % 2 !== 0) return '';
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  if (bytes.length >= 2 && bytes.length % 2 === 0 && bytes[0] === 0x00) {
    let out = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  return bytes.map(decodeWinAnsiByte).join('');
}

function parseToUnicodeCMap(streamText: string, cmap: Map<string, string>) {
  const bfcharRe = /beginbfchar([\s\S]*?)endbfchar/g;
  let m: RegExpExecArray | null;
  while ((m = bfcharRe.exec(streamText)) !== null) {
    const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let pm: RegExpExecArray | null;
    while ((pm = pairRe.exec(m[1])) !== null) {
      cmap.set(pm[1].toUpperCase(), decodeHexToUtf16OrLatin(pm[2]));
    }
  }
  const bfrangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfrangeRe.exec(streamText)) !== null) {
    const rangeRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let rm: RegExpExecArray | null;
    while ((rm = rangeRe.exec(m[1])) !== null) {
      const start = parseInt(rm[1], 16);
      const end = parseInt(rm[2], 16);
      let dst = parseInt(rm[3], 16);
      const width = rm[1].length;
      for (let code = start; code <= end && code - start < 512; code++, dst++) {
        const key = code.toString(16).toUpperCase().padStart(width, '0');
        cmap.set(key, String.fromCharCode(dst));
      }
    }
  }
}

function decodeHexUsingCMap(hex: string, cmap: Map<string, string>): string {
  const clean = hex.replace(/\s+/g, '').toUpperCase();
  if (cmap.size > 0) {
    let out = '';
    let matched = false;
    for (let i = 0; i < clean.length; ) {
      const k4 = clean.slice(i, i + 4);
      const k2 = clean.slice(i, i + 2);
      if (k4.length === 4 && cmap.has(k4)) {
        out += cmap.get(k4)!;
        i += 4;
        matched = true;
      } else if (k2.length === 2 && cmap.has(k2)) {
        out += cmap.get(k2)!;
        i += 2;
        matched = true;
      } else {
        i += 2;
      }
    }
    if (matched) return out;
  }
  return decodeHexToUtf16OrLatin(clean);
}

/**
 * Pure TypeScript zero-dependency PDF text extractor (fallback for Node/portable HTML).
 * Supports uncompressed & FlateDecode streams, WinAnsi strings, hex strings, and ToUnicode CMaps.
 */
export async function extractPdfRowsNative(buffer: ArrayBuffer): Promise<string[][]> {
  const bytes = new Uint8Array(buffer);
  const rawLatin = new TextDecoder('latin1').decode(bytes);
  const streams: string[] = [];
  const cmap = new Map<string, string>();

  const streamRe = /<<([\s\S]*?)>>\s*stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(rawLatin)) !== null) {
    const dict = match[1];
    const startIdx = match.index + match[0].length;
    const endIdx = rawLatin.indexOf('endstream', startIdx);
    if (endIdx < 0) continue;

    let endTrim = endIdx;
    while (endTrim > startIdx && (bytes[endTrim - 1] === 0x0a || bytes[endTrim - 1] === 0x0d)) {
      endTrim--;
    }

    const slice = bytes.subarray(startIdx, endTrim);
    let content = '';
    if (/\/FlateDecode\b/.test(dict)) {
      try {
        const inflated = await inflateZlibBytes(slice);
        content = new TextDecoder('latin1').decode(inflated);
      } catch {
        continue;
      }
    } else if (!/\/DCTDecode|\/JPXDecode|\/CCITTFaxDecode/.test(dict)) {
      content = new TextDecoder('latin1').decode(slice);
    }

    if (!content) continue;
    if (content.includes('beginbfchar') || content.includes('beginbfrange')) {
      parseToUnicodeCMap(content, cmap);
    } else if (content.includes('BT') && (content.includes('Tj') || content.includes('TJ'))) {
      streams.push(content);
    }
  }

  const allRows: string[][] = [];

  for (const content of streams) {
    const lineBuckets = new Map<number, Array<{ x: number; text: string }>>();
    const btRe = /BT([\s\S]*?)ET/g;
    let bm: RegExpExecArray | null;
    while ((bm = btRe.exec(content)) !== null) {
      const block = bm[1];
      let curX = 0;
      let curY = 0;

      const tmMatch = block.match(
        /(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm/
      );
      if (tmMatch) {
        curX = parseFloat(tmMatch[5]);
        curY = parseFloat(tmMatch[6]);
      } else {
        const tdMatch = block.match(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+T[dD]/);
        if (tdMatch) {
          curX = parseFloat(tdMatch[1]);
          curY = parseFloat(tdMatch[2]);
        }
      }

      const pieces: string[] = [];
      // Parse (...) Tj, <...> Tj, and [...] TJ
      const opRe =
        /\(((?:\\.|[^\\()])*)\)\s*Tj|<([0-9a-fA-F\s]+)>\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
      let om: RegExpExecArray | null;
      while ((om = opRe.exec(block)) !== null) {
        if (om[1] !== undefined) {
          pieces.push(decodePdfLiteralString(om[1]));
        } else if (om[2] !== undefined) {
          pieces.push(decodeHexUsingCMap(om[2], cmap));
        } else if (om[3] !== undefined) {
          const innerRe = /\(((?:\\.|[^\\()])*)\)|<([0-9a-fA-F\s]+)>/g;
          let im: RegExpExecArray | null;
          while ((im = innerRe.exec(om[3])) !== null) {
            if (im[1] !== undefined) pieces.push(decodePdfLiteralString(im[1]));
            else if (im[2] !== undefined) pieces.push(decodeHexUsingCMap(im[2], cmap));
          }
        }
      }

      const text = pieces.join('').trim();
      if (!text) continue;
      const yBucket = Math.round(curY / 3) * 3;
      const list = lineBuckets.get(yBucket) || [];
      list.push({ x: curX, text });
      lineBuckets.set(yBucket, list);
    }

    const sortedYs = Array.from(lineBuckets.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const items = (lineBuckets.get(y) || []).sort((a, b) => a.x - b.x);
      const cells = items.map((it) => it.text).filter(Boolean);
      if (cells.length > 0) allRows.push(cells);
    }
  }

  return allRows;
}

async function extractPdfRowsWithPdfJs(
  buffer: ArrayBuffer,
  warnings: string[]
): Promise<string[][]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (typeof window !== 'undefined' && pdfjs.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer.slice(0)),
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;
  const allRows: string[][] = [];
  const totalPages = pdf.numPages;
  const pagesToRead = Math.min(totalPages, MAX_PDF_PAGES);
  if (totalPages > MAX_PDF_PAGES) {
    warnings.push(
      `Este PDF tem ${totalPages} páginas. Foram lidas as primeiras ${MAX_PDF_PAGES} páginas para evitar travamentos.`
    );
  }

  for (let p = 1; p <= pagesToRead; p++) {
    if (allRows.length >= MAX_IMPORT_ROWS) {
      warnings.push(`Leitura do PDF interrompida ao atingir ${MAX_IMPORT_ROWS} linhas.`);
      break;
    }
    const page = await pdf.getPage(p);
    const textContent = await page.getTextContent();

    const lineBuckets = new Map<number, Array<{ x: number; w: number; str: string }>>();
    for (const rawItem of textContent.items) {
      if (!('str' in rawItem)) continue;
      const str = String(rawItem.str || '').trim();
      if (!str) continue;
      const transform = rawItem.transform as number[];
      const x = transform?.[4] ?? 0;
      const y = transform?.[5] ?? 0;
      const w = typeof rawItem.width === 'number' ? rawItem.width : str.length * 4;
      const yBucket = Math.round(y / 3) * 3;
      const bucket = lineBuckets.get(yBucket) || [];
      bucket.push({ x, w, str });
      lineBuckets.set(yBucket, bucket);
    }

    const sortedYs = Array.from(lineBuckets.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const items = (lineBuckets.get(y) || []).sort((a, b) => a.x - b.x);
      const cells: string[] = [];
      let curCell = '';
      let prevRight = -1;

      for (const item of items) {
        if (prevRight < 0) {
          curCell = item.str;
        } else {
          const gap = item.x - prevRight;
          if (gap > 14) {
            if (curCell.trim()) cells.push(curCell.trim());
            curCell = item.str;
          } else if (gap > 1.5) {
            curCell += ' ' + item.str;
          } else {
            curCell += item.str;
          }
        }
        prevRight = item.x + item.w;
      }
      if (curCell.trim()) cells.push(curCell.trim());
      if (cells.length > 0) allRows.push(cells);
      if (allRows.length >= MAX_IMPORT_ROWS) break;
    }
  }

  return allRows;
}

async function extractFromPdfBuffer(
  buffer: ArrayBuffer
): Promise<{ names: string[]; warnings: string[] }> {
  const warnings: string[] = [];
  const stats = createImportExtractionStats();
  let rows: string[][] = [];

  try {
    rows = await extractPdfRowsWithPdfJs(buffer, warnings);
  } catch {
    rows = await extractPdfRowsNative(buffer);
  }

  if (rows.length === 0) {
    // Retry native parser in case pdf.js returned nothing
    rows = await extractPdfRowsNative(buffer);
  }

  if (rows.length > MAX_IMPORT_ROWS) {
    rows = rows.slice(0, MAX_IMPORT_ROWS);
    warnings.push(`Conteúdo do PDF limitado às primeiras ${MAX_IMPORT_ROWS} linhas.`);
  }

  if (rows.length === 0) {
    warnings.push(
      'Nenhum texto selecionável foi encontrado neste PDF. Se ele foi escaneado como imagem/foto, copie os nomes ou converta para Word/Excel.'
    );
    return { names: [], warnings };
  }

  const fromTable = extractNamesFromTable(rows, stats);
  if (fromTable.length > 0) {
    const titleWarning = ignoredTitlesWarning(stats);
    if (titleWarning) warnings.push(titleWarning);
    return { names: dedupeNames(fromTable, warnings), warnings };
  }

  const lines = rows.map((r) => r.join('  '));
  const names = dedupeNames(extractNamesFromLines(lines, stats), warnings);
  const titleWarning = ignoredTitlesWarning(stats);
  if (titleWarning) warnings.push(titleWarning);
  return { names, warnings };
}

/* ===========================
 * Main Entry Point
 * =========================== */

export async function extractStudentsFromBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<StudentFileImportResult> {
  if (buffer.byteLength > MAX_IMPORT_FILE_SIZE_BYTES) {
    throw new Error(
      `Arquivo muito grande (${(buffer.byteLength / (1024 * 1024)).toFixed(1)} MB). O limite máximo para importação é 10 MB.`
    );
  }

  const ext = (fileName.split('.').pop() || '').toLowerCase();

  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv' || ext === 'ods') {
    const { names, warnings } = await extractFromExcelBuffer(buffer, ext);
    return { names, sourceLabel: 'Excel', fileName, warnings };
  }

  if (ext === 'docx' || ext === 'doc' || ext === 'rtf' || ext === 'txt') {
    const { names, warnings } = await extractFromWordBuffer(buffer, ext);
    return { names, sourceLabel: ext === 'txt' ? 'Texto' : 'Word', fileName, warnings };
  }

  if (ext === 'pdf') {
    const { names, warnings } = await extractFromPdfBuffer(buffer);
    return { names, sourceLabel: 'PDF', fileName, warnings };
  }

  throw new Error(
    'Formato não suportado. Escolha um arquivo do Excel (.xlsx, .xls, .csv), Word (.docx, .doc, .rtf) ou PDF (.pdf).'
  );
}

export async function extractStudentsFromFile(file: File): Promise<StudentFileImportResult> {
  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    throw new Error(
      `Arquivo muito grande (${(file.size / (1024 * 1024)).toFixed(1)} MB). O limite máximo para importação é 10 MB.`
    );
  }
  const buffer = await file.arrayBuffer();
  return extractStudentsFromBuffer(buffer, file.name);
}

