
import type { WorkSheet } from 'xlsx';
import { RosterItem, SchoolClass, SchoolDatabase, SchoolYear, Student } from '../types/school';
import { normalizeDatabase, normalizeDatabaseWithWarnings } from '../data/initialData';
import {
  buildActiveDiaryNumberMap,
  buildClassRoster,
  compareStudentNames,
  formatDateBR,
  formatDateTimeBR,
  getDocumentProgress,
  isValidSchoolYear,
  requiresBoletimAnterior,
} from './schoolRules';

interface ExportRow {
  'Ano Letivo': number;
  Turma: string;
  Turno: string;
  'Nº Diário': string | number;
  'Nome do Aluno': string;
  'Situação na Turma': string;
  'Data de Matrícula': string;
  'Inclusão na Turma': string;
  'Exige Boletim Escolar': string;
  'Protocolo de Transferência': string;
  'Entrega Protocolo': string;
  'Boletim Escolar': string;
  'Entrega Boletim Escolar': string;
  'Certidão de Nascimento': string;
  'Entrega Certidão': string;
  RG: string;
  'Entrega RG': string;
  CPF: string;
  'Entrega CPF': string;
  'Comprovante de Residência': string;
  'Entrega Comprovante': string;
  'Foto 3x4 (Opcional)': string;
  'Entrega Foto': string;
  'Histórico Escolar': string;
  'Entrega Histórico': string;
  'Documentos Obrigatórios': string;
  'Situação Documental': string;
  'Aluno que Necessita de Suporte Pedagógico': string;
  'Registro Suporte Pedagógico': string;
  'Progressão Parcial': string;
  'Disciplinas (Progressão Parcial)': string;
  'Registro Progressão Parcial': string;
  'Transferido (Escola)': string;
  'Destino da Transferência': string;
  'Registro Transferência': string;
  'Deixou de Frequentar': string;
  'Registro Deixou de Frequentar': string;
}

function buildRowFromRoster(item: RosterItem, cls: SchoolClass | undefined): ExportRow {
  const student = item.student;
  const afterMay = requiresBoletimAnterior(student.enrolledAt);
  const progress = getDocumentProgress(student);

  let situationLabel = 'Ativo';
  if (item.isCut) {
    situationLabel = item.movedToClassName
      ? `Cortado em ${formatDateBR(item.cutAt)} → ${item.movedToClassName}`
      : `Cortado em ${formatDateBR(item.cutAt)}`;
  } else if (item.transferredFromClassName) {
    situationLabel = `Incluído em ${formatDateBR(item.joinedAt)} (veio de ${item.transferredFromClassName})`;
  }

  return {
    'Ano Letivo': student.schoolYear,
    Turma: cls?.name ?? 'Sem turma',
    Turno: cls?.shift ?? '—',
    'Nº Diário': item.diaryNumber !== null ? item.diaryNumber : '—',
    'Nome do Aluno': student.name,
    'Situação na Turma': situationLabel,
    'Data de Matrícula': formatDateBR(student.enrolledAt),
    'Inclusão na Turma': formatDateBR(item.joinedAt),
    'Exige Boletim Escolar': afterMay ? 'Sim (a partir de maio)' : 'Não',
    'Protocolo de Transferência': student.documents.protocoloTransferencia.delivered
      ? 'Entregue'
      : 'Pendente',
    'Entrega Protocolo': student.documents.protocoloTransferencia.delivered
      ? formatDateTimeBR(student.documents.protocoloTransferencia.deliveredAt)
      : '',
    'Boletim Escolar': !afterMay
      ? 'Não exigido'
      : student.documents.boletimAnterior.delivered
        ? 'Entregue'
        : 'Pendente',
    'Entrega Boletim Escolar':
      afterMay && student.documents.boletimAnterior.delivered
        ? formatDateTimeBR(student.documents.boletimAnterior.deliveredAt)
        : '',
    'Certidão de Nascimento': student.documents.certidaoNascimento.delivered
      ? 'Entregue'
      : 'Pendente',
    'Entrega Certidão': student.documents.certidaoNascimento.delivered
      ? formatDateTimeBR(student.documents.certidaoNascimento.deliveredAt)
      : '',
    RG: student.documents.rg.delivered ? 'Entregue' : 'Pendente',
    'Entrega RG': student.documents.rg.delivered
      ? formatDateTimeBR(student.documents.rg.deliveredAt)
      : '',
    CPF: student.documents.cpf.delivered ? 'Entregue' : 'Pendente',
    'Entrega CPF': student.documents.cpf.delivered
      ? formatDateTimeBR(student.documents.cpf.deliveredAt)
      : '',
    'Comprovante de Residência': student.documents.comprovanteResidencia.delivered
      ? 'Entregue'
      : 'Pendente',
    'Entrega Comprovante': student.documents.comprovanteResidencia.delivered
      ? formatDateTimeBR(student.documents.comprovanteResidencia.deliveredAt)
      : '',
    'Foto 3x4 (Opcional)': student.documents.foto.delivered ? 'Entregue' : 'Opcional',
    'Entrega Foto': student.documents.foto.delivered
      ? formatDateTimeBR(student.documents.foto.deliveredAt)
      : '',
    'Histórico Escolar': student.documents.historicoEscolar.delivered ? 'Entregue' : 'Pendente',
    'Entrega Histórico': student.documents.historicoEscolar.delivered
      ? formatDateTimeBR(student.documents.historicoEscolar.deliveredAt)
      : '',
    'Documentos Obrigatórios': `${progress.delivered}/${progress.total}`,
    'Situação Documental': progress.isComplete ? 'Completa' : 'Pendente',
    'Aluno que Necessita de Suporte Pedagógico': student.status.suportePedagogico.active ? 'Sim' : 'Não',
    'Registro Suporte Pedagógico': student.status.suportePedagogico.active
      ? formatDateTimeBR(student.status.suportePedagogico.recordedAt)
      : '',
    'Progressão Parcial': student.status.progressaoParcial.active ? 'Sim' : 'Não',
    'Disciplinas (Progressão Parcial)': student.status.progressaoParcial.active
      ? student.status.progressaoParcial.subjects || 'Não informada'
      : '',
    'Registro Progressão Parcial': student.status.progressaoParcial.active
      ? formatDateTimeBR(student.status.progressaoParcial.recordedAt)
      : '',
    'Transferido (Escola)': student.status.transferido.active ? 'Sim' : 'Não',
    'Destino da Transferência': student.status.transferido.active
      ? student.status.transferido.destination || 'Não informado'
      : '',
    'Registro Transferência': student.status.transferido.active
      ? formatDateTimeBR(student.status.transferido.recordedAt)
      : '',
    'Deixou de Frequentar': student.status.deixouDeFrequentar.active ? 'Sim' : 'Não',
    'Registro Deixou de Frequentar': student.status.deixouDeFrequentar.active
      ? formatDateTimeBR(student.status.deixouDeFrequentar.recordedAt)
      : '',
  };
}

function buildRowsForStudents(
  students: Student[],
  classes: SchoolClass[],
  specificClass?: SchoolClass | null
): ExportRow[] {
  const classMap = new Map(classes.map((c) => [c.id, c]));

  if (specificClass) {
    const yearStudents = students.filter((s) => s.schoolYear === specificClass.schoolYear);
    const roster = buildClassRoster(
      specificClass.id,
      specificClass.schoolYear,
      yearStudents,
      undefined,
      specificClass.nextDiaryNumber
    ).sort((a, b) => compareStudentNames(a.student.name, b.student.name));
    return roster.map((item) => buildRowFromRoster(item, specificClass));
  }

  const years = Array.from(new Set(students.map((s) => s.schoolYear))).sort((a, b) => a - b);
  const activeDiaryNumbers = new Map<string, number | null>();
  for (const yr of years) {
    const yrClasses = classes.filter((c) => c.schoolYear === yr);
    const yrClassIds = yrClasses.map((c) => c.id);
    const highWaterMap = new Map<string, number | undefined>(
      yrClasses.map((c) => [c.id, c.nextDiaryNumber])
    );
    const yrStudents = students.filter((s) => s.schoolYear === yr);
    const map = buildActiveDiaryNumberMap(
      yr as SchoolYear,
      yrClassIds,
      yrStudents,
      undefined,
      highWaterMap
    );
    for (const [sid, num] of map) {
      activeDiaryNumbers.set(sid, num);
    }
  }

  return students
    .slice()
    .sort((a, b) => compareStudentNames(a.name, b.name))
    .map((s) =>
      buildRowFromRoster(
        {
          key: `active_${s.id}_${s.classId}`,
          student: s,
          classId: s.classId,
          isCut: false,
          joinedAt: s.classJoinedAt || s.enrolledAt,
          cutAt: null,
          movedToClassName: null,
          transferredFromClassName: s.transferredFromClassName,
          diaryNumber: activeDiaryNumbers.get(s.id) ?? null,
        },
        classMap.get(s.classId)
      )
    );
}

function sanitizeSheetName(name: string, used: Set<string>): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, '').trim().slice(0, 28) || 'Planilha';
  let candidate = cleaned;
  let count = 2;
  while (used.has(candidate)) {
    candidate = `${cleaned.slice(0, 25)} ${count}`;
    count += 1;
  }
  used.add(candidate);
  return candidate;
}

function autoSizeWorksheet(ws: WorkSheet, rows: ExportRow[]): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]) as Array<keyof ExportRow>;
  ws['!cols'] = headers.map((header) => {
    const maxLen = Math.max(
      header.length,
      ...rows.slice(0, 150).map((r) => String(r[header] ?? '').length)
    );
    return { wch: Math.min(Math.max(maxLen + 3, 10), 42) };
  });
}

import { saveFile, type SaveFileResult } from './downloadFile';

export type { SaveFileResult } from './downloadFile';

/** Resultado de uma exportação que também devolve o nome do arquivo. */
export interface NamedSaveResult {
  result: SaveFileResult;
  filename: string;
}

function getFileStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Salva um arquivo deixando o usuário escolher onde (Bug 7): no .exe
 * abre a janelinha do Windows; no navegador baixa normal. Se o usuário
 * cancelar a janelinha, devolve { status: 'cancelled' } e quem chamou
 * NÃO deve continuar (ex.: não apaga nada sem o backup de segurança).
 */
async function triggerDownload(
  blob: Blob,
  filename: string,
  filterName?: string,
  extensions?: string[]
): Promise<SaveFileResult> {
  return saveFile({
    filename,
    data: blob,
    title: 'Salvar arquivo do DocEscolar',
    filterName,
    extensions,
  });
}

/**
 * Lazily imports SheetJS (xlsx) only when the user actually clicks Export to Excel,
 * dramatically reducing startup JS parse time and RAM usage on older computers.
 */
export async function exportToExcel(
  students: Student[],
  classes: SchoolClass[],
  scopeLabel: string,
  tabMode: 'none' | 'byClass' | 'byYear',
  specificClass?: SchoolClass | null
): Promise<SaveFileResult> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>(['Geral']);

  const allRows = buildRowsForStudents(students, classes, specificClass);
  const mainSheet = XLSX.utils.json_to_sheet(allRows);
  autoSizeWorksheet(mainSheet, allRows);
  XLSX.utils.book_append_sheet(wb, mainSheet, 'Geral');

  // Dedicated exclusive tabs for Suporte Pedagógico and Progressão Parcial
  const suporteRows = allRows.filter(
    (r) =>
      r['Aluno que Necessita de Suporte Pedagógico'] === 'Sim' &&
      !String(r['Situação na Turma']).startsWith('Cortado')
  );
  const suporteSheet = XLSX.utils.json_to_sheet(
    suporteRows.length > 0
      ? suporteRows
      : [{ Aviso: 'Nenhum aluno marcado em Suporte Pedagógico neste recorte.' }]
  );
  if (suporteRows.length > 0) autoSizeWorksheet(suporteSheet, suporteRows);
  XLSX.utils.book_append_sheet(wb, suporteSheet, sanitizeSheetName('Suporte Pedagógico', usedNames));

  const progRows = allRows.filter(
    (r) =>
      r['Progressão Parcial'] === 'Sim' &&
      !String(r['Situação na Turma']).startsWith('Cortado')
  );
  const progSheet = XLSX.utils.json_to_sheet(
    progRows.length > 0
      ? progRows
      : [{ Aviso: 'Nenhum aluno marcado em Progressão Parcial neste recorte.' }]
  );
  if (progRows.length > 0) autoSizeWorksheet(progSheet, progRows);
  XLSX.utils.book_append_sheet(wb, progSheet, sanitizeSheetName('Progressão Parcial', usedNames));

  if (tabMode === 'byClass') {
    for (const cls of classes) {
      const rows = buildRowsForStudents(students, classes, cls);
      if (rows.length === 0) continue;
      const ws = XLSX.utils.json_to_sheet(rows);
      autoSizeWorksheet(ws, rows);
      XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(cls.name, usedNames));
    }
  } else if (tabMode === 'byYear') {
    const years = Array.from(new Set(students.map((s) => s.schoolYear))).sort((a, b) => a - b);
    for (const yr of years) {
      const yearStudents = students.filter((s) => s.schoolYear === yr);
      if (yearStudents.length === 0) continue;
      const rows = buildRowsForStudents(yearStudents, classes);
      const ws = XLSX.utils.json_to_sheet(rows);
      autoSizeWorksheet(ws, rows);
      XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(`Ano ${yr}`, usedNames));
    }
  }

  const safeScope = scopeLabel.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  const filename = `docescolar-${safeScope || 'dados'}-${getFileStamp()}.xlsx`;
  // Gera os bytes da planilha e salva com a janelinha de escolher onde
  // (no .exe). Antes usava XLSX.writeFile, que baixa direto sem perguntar
  // e, dentro do .exe, podia não baixar nada.
  const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as unknown as ArrayBuffer;
  return triggerDownload(
    new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename,
    'Planilha Excel',
    ['xlsx']
  );
}

/**
 * Neutralizes spreadsheet formula injection (CSV Injection / DDE):
 * any cell whose first non-whitespace character is =, +, -, @, |, or %
 * is prefixed with a single quote (') so Excel/Calc treats it as plain text.
 */
export function escapeCsvCell(val: string | number): string {
  let str = String(val ?? '');
  if (/^[\t\r\n ]*[=+\-@|%]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportToCSV(
  students: Student[],
  classes: SchoolClass[],
  scopeLabel: string,
  specificClass?: SchoolClass | null
): Promise<SaveFileResult | null> {
  const rows = buildRowsForStudents(students, classes, specificClass);
  if (rows.length === 0) return null;

  const headers = Object.keys(rows[0]) as Array<keyof ExportRow>;

  const lines = [
    headers.map((h) => escapeCsvCell(h)).join(';'),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(';')),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const safeScope = scopeLabel.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  return triggerDownload(
    blob,
    `docescolar-${safeScope || 'dados'}-${getFileStamp()}.csv`,
    'Arquivo CSV',
    ['csv']
  );
}

export async function exportBackupJSON(db: SchoolDatabase): Promise<SaveFileResult> {
  const blob = new Blob([JSON.stringify(db)], {
    type: 'application/json;charset=utf-8;',
  });
  return triggerDownload(
    blob,
    `docescolar-backup-2027-2040-${getFileStamp()}.json`,
    'Backup DocEscolar',
    ['json']
  );
}

export async function exportAutoBackupJSON(
  db: SchoolDatabase,
  reason: 'restaurar' | 'limpar' | 'excluir'
): Promise<NamedSaveResult> {
  const filename = `docescolar-backup-antes-de-${reason}-${getFileStamp()}.json`;
  const blob = new Blob([JSON.stringify(db)], {
    type: 'application/json;charset=utf-8;',
  });
  const result = await triggerDownload(blob, filename, 'Backup DocEscolar', ['json']);
  return { result, filename };
}

export async function exportEmergencyBackupJSON(
  db: Partial<SchoolDatabase>
): Promise<NamedSaveResult> {
  const filename = `docescolar-backup-emergencia-${getFileStamp()}.json`;
  const blob = new Blob([JSON.stringify(db, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const result = await triggerDownload(blob, filename, 'Backup DocEscolar', ['json']);
  return { result, filename };
}

function assertValidBackupYears(parsed: Partial<SchoolDatabase>): void {
  const invalidYears = new Set<string>();
  const classes = Array.isArray(parsed.classes) ? parsed.classes : [];
  const students = Array.isArray(parsed.students) ? parsed.students : [];

  for (const cls of classes) {
    const rawYear = (cls as { schoolYear?: unknown })?.schoolYear;
    if (rawYear !== undefined && rawYear !== null) {
      const yr = Number(rawYear);
      if (!isValidSchoolYear(yr)) {
        invalidYears.add(String(rawYear));
      }
    } else {
      invalidYears.add('ausente');
    }
  }

  for (const st of students) {
    const rawYear = (st as { schoolYear?: unknown })?.schoolYear;
    if (rawYear !== undefined && rawYear !== null) {
      const yr = Number(rawYear);
      if (!isValidSchoolYear(yr)) {
        invalidYears.add(String(rawYear));
      }
    } else {
      invalidYears.add('ausente');
    }
  }

  if (invalidYears.size > 0) {
    const found = Array.from(invalidYears).join(', ');
    throw new Error(
      `Ano inválido no arquivo. Anos aceitos: 2027 a 2040. (Encontrado: ${found})`
    );
  }
}

export function parseBackupJSONWithWarnings(text: string): {
  db: SchoolDatabase;
  warnings: string[];
} {
  let parsed: Partial<SchoolDatabase>;
  try {
    parsed = JSON.parse(text) as Partial<SchoolDatabase>;
  } catch {
    throw new Error('Arquivo JSON corrompido ou fora do formato esperado.');
  }
  if (!parsed || !Array.isArray(parsed.classes) || !Array.isArray(parsed.students)) {
    throw new Error('Arquivo inválido: não contém turmas e alunos no formato do DocEscolar.');
  }
  assertValidBackupYears(parsed);
  return normalizeDatabaseWithWarnings(parsed);
}

export function parseBackupJSON(text: string): SchoolDatabase {
  const parsed = JSON.parse(text) as Partial<SchoolDatabase>;
  if (!parsed || !Array.isArray(parsed.classes) || !Array.isArray(parsed.students)) {
    throw new Error('Arquivo inválido: não contém turmas e alunos no formato do DocEscolar.');
  }
  assertValidBackupYears(parsed);
  return normalizeDatabase(parsed);
}

