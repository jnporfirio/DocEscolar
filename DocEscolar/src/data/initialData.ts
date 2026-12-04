
import {
  ClassTransferRecord,
  SchoolClass,
  SchoolDatabase,
  StatusRecord,
  Student,
} from '../types/school';
import {
  createEmptyDocuments,
  isValidSchoolYear,
  normalizeSchoolYear,
  sanitizeStudentName,
} from '../utils/schoolRules';
import { DEFAULT_APPEARANCE, normalizeAppearance } from '../utils/themes';

export const CURRENT_DB_VERSION = 5;
export const MIRROR_STORAGE_KEY = 'docescolar_db_mirror';
export const LEGACY_STORAGE_KEYS = [
  'docescolar_db_mirror',
  'docescolar_db_v5',
  'docescolar_db_v4',
  'docescolar_db_v3',
  'docescolar_db_v2',
  'docescolar_db_v1',
] as const;

export const EMPTY_SCHOOL_DATA: SchoolDatabase = {
  version: CURRENT_DB_VERSION,
  appearance: DEFAULT_APPEARANCE,
  classes: [],
  students: [],
};

const LEGACY_DEMO_CLASS_IDS = new Set(['turma_2026_6a', 'turma_2026_7b', 'turma_2026_9a']);
const LEGACY_DEMO_STUDENT_IDS = new Set(['alu_1', 'alu_2', 'alu_3', 'alu_4', 'alu_5']);

function isLegacyDemoOnly(raw: Partial<SchoolDatabase>): boolean {
  const classes = Array.isArray(raw.classes) ? raw.classes : [];
  const students = Array.isArray(raw.students) ? raw.students : [];
  if (classes.length === 0 && students.length === 0) return false;
  const allDemoClasses = classes.every((c) => LEGACY_DEMO_CLASS_IDS.has(String(c.id)));
  const allDemoStudents = students.every((s) => LEGACY_DEMO_STUDENT_IDS.has(String(s.id)));
  return allDemoClasses && allDemoStudents;
}

function sanitizeHex(val: unknown): string | undefined {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val) ? val : undefined;
}

function sanitizePositiveInt(val: unknown): number | null {
  return typeof val === 'number' && Number.isInteger(val) && val > 0 ? val : null;
}

export interface InvalidYearInfo {
  /** Distinct invalid year values found, as written in the stored data. */
  found: string[];
  classCount: number;
  studentCount: number;
}

/**
 * Scans stored (not yet normalized) data for school years outside 2027–2040.
 * Only explicit year values are flagged — a missing year is derived later from
 * the class / enrollment date and is not an invalid year. Legacy demo-only
 * databases are ignored (they are discarded by normalization, not remapped).
 * Returns null when every explicit year is valid.
 */
export function findInvalidYears(
  raw: Partial<SchoolDatabase> | null | undefined
): InvalidYearInfo | null {
  if (!raw || !Array.isArray(raw.classes) || !Array.isArray(raw.students)) return null;
  if (isLegacyDemoOnly(raw)) return null;

  const found: string[] = [];
  let classCount = 0;
  let studentCount = 0;
  const add = (v: unknown) => {
    const s = String(v);
    if (!found.includes(s)) found.push(s);
  };

  for (const c of raw.classes) {
    const y = (c as { schoolYear?: unknown } | null | undefined)?.schoolYear;
    if (y !== undefined && y !== null && !isValidSchoolYear(y)) {
      add(y);
      classCount += 1;
    }
  }
  for (const s of raw.students) {
    const y = (s as { schoolYear?: unknown } | null | undefined)?.schoolYear;
    if (y !== undefined && y !== null && !isValidSchoolYear(y)) {
      add(y);
      studentCount += 1;
    }
  }

  if (found.length === 0) return null;
  return { found, classCount, studentCount };
}

export interface NormalizedDatabaseResult {
  db: SchoolDatabase;
  warnings: string[];
}

/**
 * Safely migrates any older v1..v5 or imported JSON database into the current schema
 * WITHOUT deleting user classes or students, collecting warnings for out-of-range years
 * or orphan class references.
 */
export function normalizeDatabaseWithWarnings(
  raw: Partial<SchoolDatabase> | null | undefined
): NormalizedDatabaseResult {
  if (!raw || !Array.isArray(raw.classes) || !Array.isArray(raw.students)) {
    throw new Error('Estrutura de banco inválida: listas de turmas e alunos ausentes.');
  }

  if (isLegacyDemoOnly(raw)) {
    return { db: EMPTY_SCHOOL_DATA, warnings: [] };
  }

  const warnings: string[] = [];
  const invalidClassYears = new Set<string>();
  const invalidStudentYears = new Set<string>();

  const classes: SchoolClass[] = raw.classes.map((c) => {
    let schoolYear = normalizeSchoolYear(c.schoolYear);
    if (!isValidSchoolYear(c.schoolYear)) {
      invalidClassYears.add(String(c.schoolYear ?? 'indefinido'));
      schoolYear = 2027;
    }
    const nextDiaryNumber = sanitizePositiveInt(c.nextDiaryNumber) ?? undefined;
    return {
      id: String(c.id),
      name: String(c.name || 'Turma').trim() || 'Turma',
      shift:
        c.shift === 'Manhã' || c.shift === 'Tarde' || c.shift === 'Integral' || c.shift === 'Noite'
          ? c.shift
          : 'Manhã',
      schoolYear,
      color: sanitizeHex(c.color),
      nextDiaryNumber,
      createdAt: c.createdAt || new Date().toISOString(),
    };
  });

  const classYearMap = new Map(classes.map((c) => [c.id, c.schoolYear]));
  const classIdSet = new Set(classes.map((c) => c.id));
  let orphanCount = 0;

  const students: Student[] = raw.students.map((s) => {
    const rawYear =
      s.schoolYear ??
      classYearMap.get(s.classId) ??
      (s.enrolledAt ? Number(s.enrolledAt.slice(0, 4)) : undefined);
    let schoolYear = normalizeSchoolYear(rawYear);
    if (!isValidSchoolYear(rawYear)) {
      invalidStudentYears.add(String(rawYear ?? 'indefinido'));
      schoolYear = 2027;
    }

    const classId = String(s.classId || '');
    if (!classIdSet.has(classId)) {
      orphanCount += 1;
    }

    const baseDocs = createEmptyDocuments();
    const incomingDocs = s.documents ?? baseDocs;
    const documents: Student['documents'] = {
      protocoloTransferencia:
        incomingDocs.protocoloTransferencia ?? baseDocs.protocoloTransferencia,
      boletimAnterior: incomingDocs.boletimAnterior ?? baseDocs.boletimAnterior,
      certidaoNascimento: incomingDocs.certidaoNascimento ?? baseDocs.certidaoNascimento,
      rg: incomingDocs.rg ?? baseDocs.rg,
      cpf: incomingDocs.cpf ?? baseDocs.cpf,
      comprovanteResidencia:
        incomingDocs.comprovanteResidencia ?? baseDocs.comprovanteResidencia,
      foto: incomingDocs.foto ?? baseDocs.foto,
      historicoEscolar: incomingDocs.historicoEscolar ?? baseDocs.historicoEscolar,
    };

    const enrolledAt = s.enrolledAt || `${schoolYear}-02-02`;
    const previousClasses: ClassTransferRecord[] = Array.isArray(s.previousClasses)
      ? s.previousClasses.map((p) => ({
          classId: String(p.classId),
          className: String(p.className || 'Turma'),
          joinedAt: p.joinedAt || enrolledAt,
          cutAt: p.cutAt || enrolledAt,
          movedToClassId: String(p.movedToClassId || ''),
          movedToClassName: String(p.movedToClassName || ''),
          diaryNumber: sanitizePositiveInt(p.diaryNumber),
        }))
      : [];

    const cleanedName = sanitizeStudentName(String(s.name || 'Sem nome')) || 'Sem nome';

    const transferActive = Boolean(s.status?.transferido?.active);
    const transferDestination = transferActive
      ? String(s.status?.transferido?.destination ?? '').trim()
      : '';

    return {
      id: String(s.id),
      name: cleanedName,
      nameColor: sanitizeHex(s.nameColor),
      classId,
      schoolYear,
      diaryNumber: sanitizePositiveInt(s.diaryNumber),
      enrolledAt,
      classJoinedAt: s.classJoinedAt || enrolledAt,
      transferredFromClassName: s.transferredFromClassName ?? null,
      previousClasses,
      createdAt: s.createdAt || new Date().toISOString(),
      documents,
      status: {
        suportePedagogico:
          s.status?.suportePedagogico ??
          (s.status as unknown as { especial?: StatusRecord })?.especial ?? {
            active: false,
            recordedAt: null,
          },
        progressaoParcial: {
          active: s.status?.progressaoParcial?.active ?? false,
          recordedAt: s.status?.progressaoParcial?.recordedAt ?? null,
          subjects: s.status?.progressaoParcial?.subjects ?? '',
        },
        transferido: {
          active: transferActive,
          recordedAt: transferActive ? (s.status?.transferido?.recordedAt ?? null) : null,
          destination: transferDestination,
        },
        deixouDeFrequentar: transferActive
          ? { active: false, recordedAt: null }
          : (s.status?.deixouDeFrequentar ?? { active: false, recordedAt: null }),
      },
      history: Array.isArray(s.history) ? s.history.slice(0, 20) : [],
    };
  });

  if (invalidClassYears.size > 0 || invalidStudentYears.size > 0) {
    const allBadYears = Array.from(new Set([...invalidClassYears, ...invalidStudentYears])).join(
      ', '
    );
    warnings.push(
      `Atenção: foram encontrados registros com ano letivo fora do intervalo 2027–2040 (${allBadYears}). Eles foram exibidos no ano 2027 para evitar perda de dados.`
    );
  }

  if (orphanCount > 0) {
    warnings.push(
      `Atenção: ${orphanCount} aluno(s) está(ão) vinculado(s) a uma turma inexistente (ID órfão). Use o botão de recuperação no aviso superior para vinculá-los a uma turma.`
    );
  }

  return {
    db: {
      version: CURRENT_DB_VERSION,
      savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : undefined,
      appearance: normalizeAppearance(raw.appearance),
      classes,
      students,
    },
    warnings,
  };
}

export function normalizeDatabase(raw: Partial<SchoolDatabase> | null | undefined): SchoolDatabase {
  if (!raw || !Array.isArray(raw.classes) || !Array.isArray(raw.students)) {
    return EMPTY_SCHOOL_DATA;
  }
  return normalizeDatabaseWithWarnings(raw).db;
}

export function readSyncMirrorRaw(): { key: string; raw: Partial<SchoolDatabase> } | null {
  if (typeof localStorage === 'undefined') return null;
  for (const key of LEGACY_STORAGE_KEYS) {
    try {
      const text = localStorage.getItem(key);
      if (!text) continue;
      const parsed = JSON.parse(text) as Partial<SchoolDatabase>;
      if (parsed && Array.isArray(parsed.classes) && Array.isArray(parsed.students)) {
        return { key, raw: parsed };
      }
    } catch {
      // Ignore corrupt single legacy key and check next
    }
  }
  return null;
}

