
import {
  BaseDocumentKey,
  DocumentKey,
  RosterItem,
  SCHOOL_YEARS,
  SchoolClass,
  SchoolDatabase,
  SchoolYear,
  StatusKey,
  Student,
} from '../types/school';

export interface DocumentDefinition {
  key: DocumentKey;
  label: string;
  shortLabel: string;
  afterMayOnly?: boolean;
  optional?: boolean;
}

export const BASE_DOCUMENTS: DocumentDefinition[] = [
  { key: 'protocoloTransferencia', label: 'Protocolo de transferência', shortLabel: 'Protocolo' },
  { key: 'certidaoNascimento', label: 'Certidão de Nascimento', shortLabel: 'Certidão' },
  { key: 'rg', label: 'RG', shortLabel: 'RG' },
  { key: 'cpf', label: 'CPF', shortLabel: 'CPF' },
  { key: 'comprovanteResidencia', label: 'Comprovante de residência', shortLabel: 'Comprovante' },
  { key: 'foto', label: 'Foto 3x4', shortLabel: 'Foto (Opc.)', optional: true },
  { key: 'historicoEscolar', label: 'Histórico Escolar', shortLabel: 'Histórico' },
];

export const BOLETIM_DOCUMENT: DocumentDefinition = {
  key: 'boletimAnterior',
  label: 'Boletim escolar',
  shortLabel: 'Boletim',
  afterMayOnly: true,
};

export const ALL_DOCUMENTS: DocumentDefinition[] = [
  BASE_DOCUMENTS[0], // Protocolo de transferência
  BOLETIM_DOCUMENT, // Boletim escolar (obrigatório a partir de maio)
  ...BASE_DOCUMENTS.slice(1), // Certidão, RG, CPF, Comprovante de residência, Foto 3x4, Histórico Escolar
];

export const STATUS_LABELS: Record<StatusKey, string> = {
  suportePedagogico: 'Aluno que Necessita de Suporte Pedagógico',
  progressaoParcial: 'Progressão Parcial',
  transferido: 'Transferido',
  deixouDeFrequentar: 'Deixou de Frequentar',
};

/**
 * Strips pasted list bullets (•, -, *, etc.) and optional leading list numbering ("1 - ", "1. ")
 * so pasted student lists always stay clean and sort properly.
 */
export function sanitizeStudentName(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^(?:[•·▪◦●*\-–—]+\s*)+/g, '')
    .replace(/^\d+\s*[-.)–—]\s+/, '')
    .replace(/^(?:[•·▪◦●*\-–—]+\s*)+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalized comparison key (accent- and case-insensitive) used to prevent duplicate names/classes.
 */
export function normalizeEntityKey(raw: string): string {
  return sanitizeStudentName(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Compares two student names alphabetically in Brazilian Portuguese (pt-BR),
 * ignoring any leading punctuation/bullets so late additions always sort strictly A-Z.
 */
export function compareStudentNames(a: string, b: string): number {
  const cleanA = String(a || '')
    .trim()
    .replace(/^[^A-Za-zÀ-ÖØ-öø-ÿ0-9]+/, '');
  const cleanB = String(b || '')
    .trim()
    .replace(/^[^A-Za-zÀ-ÖØ-öø-ÿ0-9]+/, '');
  return cleanA.localeCompare(cleanB, 'pt-BR', { sensitivity: 'base' });
}

export function isValidSchoolYear(value: unknown): value is SchoolYear {
  const num = Number(value);
  return Number.isInteger(num) && (SCHOOL_YEARS as readonly number[]).includes(num);
}

export function normalizeSchoolYear(value: unknown): SchoolYear {
  const num = Number(value);
  if ((SCHOOL_YEARS as readonly number[]).includes(num)) {
    return num as SchoolYear;
  }
  return 2027;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns true if the student's enrollment date is from the beginning of May onwards (May–December).
 */
export function requiresBoletimAnterior(enrolledAt: string): boolean {
  if (!enrolledAt) return false;
  const parts = enrolledAt.split('-');
  if (parts.length < 2) return false;
  const month = Number(parts[1]);
  return Number.isFinite(month) && month >= 5;
}

export function getApplicableDocuments(student: Pick<Student, 'enrolledAt'>): DocumentDefinition[] {
  return requiresBoletimAnterior(student.enrolledAt) ? ALL_DOCUMENTS : BASE_DOCUMENTS;
}

/**
 * Computes required documentation progress.
 * "Foto 3x4" is optional and NEVER causes documentation pending status when unchecked.
 */
export function getDocumentProgress(student: Student): {
  delivered: number;
  total: number;
  pending: number;
  percent: number;
  isComplete: boolean;
} {
  const requiredDocs = getApplicableDocuments(student).filter((doc) => !doc.optional);
  const delivered = requiredDocs.filter((doc) => student.documents[doc.key]?.delivered).length;
  const total = requiredDocs.length;
  const pending = total - delivered;
  return {
    delivered,
    total,
    pending,
    percent: total > 0 ? Math.round((delivered / total) * 100) : 0,
    isComplete: pending === 0,
  };
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Validates an internal class transfer date:
 * - Must be a valid YYYY-MM-DD date within the student's schoolYear.
 * - Cannot be before the student's initial enrollment or current class entry date.
 * - Cannot be in the future when the school year has started (today >= minDate or today in schoolYear).
 */
export function validateTransferDate(
  transferDate: string,
  student: Pick<Student, 'enrolledAt' | 'classJoinedAt' | 'schoolYear'>,
  referenceTodayISO: string = getTodayISO()
): string | null {
  if (!transferDate || !isValidIsoDate(transferDate)) {
    return 'Informe uma data de transferência válida.';
  }

  const yearStart = `${student.schoolYear}-01-01`;
  const yearEnd = `${student.schoolYear}-12-31`;
  if (transferDate < yearStart || transferDate > yearEnd) {
    return `A data de transferência deve estar dentro do ano letivo ${student.schoolYear}.`;
  }

  const minDate =
    student.classJoinedAt && student.classJoinedAt > student.enrolledAt
      ? student.classJoinedAt
      : student.enrolledAt;

  if (minDate && transferDate < minDate) {
    return `A data de transferência não pode ser anterior à matrícula/entrada na turma (${formatDateBR(minDate)}).`;
  }

  if (referenceTodayISO >= yearStart && transferDate > referenceTodayISO) {
    return `A data de transferência não pode ser no futuro (hoje é ${formatDateBR(referenceTodayISO)}).`;
  }

  return null;
}

function isPositiveInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val > 0;
}

/**
 * Persists missing diary numbers onto Student.diaryNumber, ClassTransferRecord.diaryNumber,
 * and SchoolClass.nextDiaryNumber without EVER altering an already-assigned number or reusing
 * a freed number.
 */
export function assignMissingDiaryNumbers(
  db: SchoolDatabase,
  referenceDateISO: string = getTodayISO()
): { db: SchoolDatabase; changed: boolean } {
  let changed = false;

  const nextClasses: SchoolClass[] = db.classes.map((c) => ({ ...c }));
  const nextStudents: Student[] = db.students.map((s) => ({
    ...s,
    previousClasses: s.previousClasses.map((p) => ({ ...p })),
  }));

  for (let cIdx = 0; cIdx < nextClasses.length; cIdx += 1) {
    const cls = nextClasses[cIdx];
    const cutoff = `${cls.schoolYear}-02-15`;

    type EntryRef =
      | {
          kind: 'active';
          student: Student;
          joinedAt: string;
          cutAt: null;
          diaryNumber: number | null;
        }
      | {
          kind: 'cut';
          student: Student;
          prevIndex: number;
          joinedAt: string;
          cutAt: string;
          diaryNumber: number | null;
        };

    const entries: EntryRef[] = [];
    for (const s of nextStudents) {
      if (s.schoolYear !== cls.schoolYear) continue;
      if (s.classId === cls.id) {
        entries.push({
          kind: 'active',
          student: s,
          joinedAt: s.classJoinedAt || s.enrolledAt || `${cls.schoolYear}-02-02`,
          cutAt: null,
          diaryNumber: isPositiveInt(s.diaryNumber) ? s.diaryNumber : null,
        });
      }
      for (let pi = 0; pi < s.previousClasses.length; pi += 1) {
        const prev = s.previousClasses[pi];
        if (prev.classId === cls.id) {
          entries.push({
            kind: 'cut',
            student: s,
            prevIndex: pi,
            joinedAt: prev.joinedAt || s.enrolledAt || `${cls.schoolYear}-02-02`,
            cutAt: prev.cutAt,
            diaryNumber: isPositiveInt(prev.diaryNumber) ? prev.diaryNumber : null,
          });
        }
      }
    }

    const hasPersistedNumber =
      isPositiveInt(cls.nextDiaryNumber) || entries.some((e) => e.diaryNumber !== null);
    const hasLateEntry = entries.some((e) => e.joinedAt > cutoff);
    const numberingActive = referenceDateISO > cutoff || hasLateEntry || hasPersistedNumber;

    if (!numberingActive) continue;

    let maxUsed = isPositiveInt(cls.nextDiaryNumber) ? cls.nextDiaryNumber - 1 : 0;
    for (const e of entries) {
      if (e.diaryNumber !== null && e.diaryNumber > maxUsed) {
        maxUsed = e.diaryNumber;
      }
    }

    // Only assign numbers to entries that don't have one yet (never recalculate existing numbers!)
    const unnumberedBase = entries
      .filter(
        (e) =>
          e.diaryNumber === null &&
          e.joinedAt <= cutoff &&
          (e.kind === 'active' || e.cutAt > cutoff)
      )
      .sort((a, b) => compareStudentNames(a.student.name, b.student.name));

    const unnumberedLate = entries
      .filter((e) => e.diaryNumber === null && e.joinedAt > cutoff)
      .sort((a, b) => {
        if (a.joinedAt !== b.joinedAt) return a.joinedAt.localeCompare(b.joinedAt);
        if (a.student.createdAt !== b.student.createdAt) {
          return a.student.createdAt.localeCompare(b.student.createdAt);
        }
        return compareStudentNames(a.student.name, b.student.name);
      });

    let nextNum = maxUsed + 1;

    for (const entry of [...unnumberedBase, ...unnumberedLate]) {
      if (entry.kind === 'active') {
        entry.student.diaryNumber = nextNum;
      } else {
        entry.student.previousClasses[entry.prevIndex].diaryNumber = nextNum;
      }
      nextNum += 1;
      changed = true;
    }

    if (!isPositiveInt(cls.nextDiaryNumber) || cls.nextDiaryNumber < nextNum) {
      if (nextNum > 1) {
        cls.nextDiaryNumber = nextNum;
        changed = true;
      }
    }
  }

  if (!changed) {
    return { db, changed: false };
  }

  return {
    db: {
      ...db,
      classes: nextClasses,
      students: nextStudents,
    },
    changed: true,
  };
}

/**
 * Builds the physical diary roster for a single class.
 * Persisted diary numbers (student.diaryNumber / prev.diaryNumber) are ALWAYS respected as-is
 * and never recalculated by alphabetical order.
 */
export function buildClassRoster(
  classId: string,
  schoolYear: SchoolYear,
  studentsInYear: Student[],
  referenceDateISO: string = getTodayISO(),
  classHighWater?: number
): RosterItem[] {
  const cutoff = `${schoolYear}-02-15`;
  const rawEntries: Array<{
    key: string;
    student: Student;
    isCut: boolean;
    joinedAt: string;
    cutAt: string | null;
    movedToClassName: string | null;
    transferredFromClassName: string | null;
    persistedNumber: number | null;
  }> = [];

  for (const s of studentsInYear) {
    if (s.classId === classId) {
      rawEntries.push({
        key: `active_${s.id}_${classId}`,
        student: s,
        isCut: false,
        joinedAt: s.classJoinedAt || s.enrolledAt || `${schoolYear}-02-02`,
        cutAt: null,
        movedToClassName: null,
        transferredFromClassName: s.transferredFromClassName,
        persistedNumber: isPositiveInt(s.diaryNumber) ? s.diaryNumber : null,
      });
    }

    if (s.previousClasses && s.previousClasses.length > 0) {
      for (let i = 0; i < s.previousClasses.length; i += 1) {
        const prev = s.previousClasses[i];
        if (prev.classId === classId) {
          rawEntries.push({
            key: `cut_${s.id}_${classId}_${prev.cutAt}_${i}`,
            student: s,
            isCut: true,
            joinedAt: prev.joinedAt || s.enrolledAt || `${schoolYear}-02-02`,
            cutAt: prev.cutAt,
            movedToClassName: prev.movedToClassName,
            transferredFromClassName: null,
            persistedNumber: isPositiveInt(prev.diaryNumber) ? prev.diaryNumber : null,
          });
        }
      }
    }
  }

  const hasLateEntry = rawEntries.some((e) => e.joinedAt > cutoff);
  const hasPersisted =
    isPositiveInt(classHighWater) || rawEntries.some((e) => e.persistedNumber !== null);
  const numberingActive = referenceDateISO > cutoff || hasLateEntry || hasPersisted;

  const numberByKey = new Map<string, number>();

  if (numberingActive) {
    let maxUsed = isPositiveInt(classHighWater) ? classHighWater - 1 : 0;
    for (const entry of rawEntries) {
      if (entry.persistedNumber !== null) {
        numberByKey.set(entry.key, entry.persistedNumber);
        if (entry.persistedNumber > maxUsed) {
          maxUsed = entry.persistedNumber;
        }
      }
    }

    let nextNum = maxUsed + 1;

    const unnumberedBase = rawEntries
      .filter(
        (e) =>
          e.persistedNumber === null &&
          e.joinedAt <= cutoff &&
          (!e.isCut || (e.cutAt !== null && e.cutAt > cutoff))
      )
      .sort((a, b) => compareStudentNames(a.student.name, b.student.name));

    for (const entry of unnumberedBase) {
      numberByKey.set(entry.key, nextNum);
      nextNum += 1;
    }

    const unnumberedLate = rawEntries
      .filter((e) => e.persistedNumber === null && e.joinedAt > cutoff)
      .sort((a, b) => {
        if (a.joinedAt !== b.joinedAt) return a.joinedAt.localeCompare(b.joinedAt);
        if (a.student.createdAt !== b.student.createdAt) {
          return a.student.createdAt.localeCompare(b.student.createdAt);
        }
        return compareStudentNames(a.student.name, b.student.name);
      });

    for (const entry of unnumberedLate) {
      numberByKey.set(entry.key, nextNum);
      nextNum += 1;
    }
  }

  return rawEntries.map((entry) => ({
    key: entry.key,
    student: entry.student,
    classId,
    isCut: entry.isCut,
    joinedAt: entry.joinedAt,
    cutAt: entry.cutAt,
    movedToClassName: entry.movedToClassName,
    transferredFromClassName: entry.transferredFromClassName,
    diaryNumber: numberByKey.get(entry.key) ?? null,
  }));
}

export function buildActiveDiaryNumberMap(
  schoolYear: SchoolYear,
  classIds: string[],
  studentsInYear: Student[],
  referenceDateISO: string = getTodayISO(),
  classHighWaterMap?: Map<string, number | undefined>
): Map<string, number | null> {
  const result = new Map<string, number | null>();
  for (const cid of classIds) {
    const roster = buildClassRoster(
      cid,
      schoolYear,
      studentsInYear,
      referenceDateISO,
      classHighWaterMap?.get(cid)
    );
    for (const item of roster) {
      if (!item.isCut) {
        result.set(item.student.id, item.diaryNumber);
      }
    }
  }
  return result;
}

export function getStudentInitials(name: string): string {
  const cleaned = sanitizeStudentName(name);
  const parts = cleaned
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return 'AL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function createEmptyDocuments(): Student['documents'] {
  const baseKeys: BaseDocumentKey[] = [
    'protocoloTransferencia',
    'certidaoNascimento',
    'rg',
    'cpf',
    'comprovanteResidencia',
    'foto',
    'historicoEscolar',
  ];

  const docs = {} as Student['documents'];
  for (const key of baseKeys) {
    docs[key] = { delivered: false, deliveredAt: null };
  }
  docs.boletimAnterior = { delivered: false, deliveredAt: null };
  return docs;
}

export function getDefaultDateForYear(year: SchoolYear): string {
  const now = new Date();
  const currentYear = now.getFullYear();
  if (currentYear === year) {
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${year}-${m}-${d}`;
  }
  return `${year}-02-02`;
}

export function formatDateBR(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTimeBR(isoStr: string | null | undefined): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

export function formatTimeHM(isoStr: string | null | undefined): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatShortDateTimeBR(isoStr: string | null | undefined): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month} ${hours}:${minutes}`;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  const r1 = Math.random().toString(36).slice(2, 10);
  const r2 = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${r1}_${r2}`;
}

