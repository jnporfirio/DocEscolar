
export type BaseDocumentKey =
  | 'protocoloTransferencia'
  | 'certidaoNascimento'
  | 'rg'
  | 'cpf'
  | 'comprovanteResidencia'
  | 'foto'
  | 'historicoEscolar';

export type DocumentKey = BaseDocumentKey | 'boletimAnterior';

export type StatusKey =
  | 'suportePedagogico'
  | 'progressaoParcial'
  | 'transferido'
  | 'deixouDeFrequentar';

export const SCHOOL_YEARS = [
  2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036, 2037, 2038, 2039, 2040,
] as const;
export type SchoolYear = (typeof SCHOOL_YEARS)[number];

export const MAX_STUDENTS_PER_YEAR = 5000;

export type ThemePresetId = 'secretaria' | 'escolaVerde' | 'papelQuente' | 'indigo' | 'escuro';

export interface AppAppearance {
  themePreset: ThemePresetId;
  accentColor: string;
}

export interface DocumentRecord {
  delivered: boolean;
  deliveredAt: string | null;
}

export interface StatusRecord {
  active: boolean;
  recordedAt: string | null;
}

export interface PartialProgressionStatusRecord extends StatusRecord {
  subjects: string;
}

export interface TransferStatusRecord extends StatusRecord {
  destination: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  action: string;
}

export interface ClassTransferRecord {
  classId: string;
  className: string;
  /** YYYY-MM-DD when the student joined this class */
  joinedAt: string;
  /** YYYY-MM-DD when the student was cut/transferred out of this class */
  cutAt: string;
  movedToClassId: string;
  movedToClassName: string;
  /** Persisted diary number held in this previous class before transfer */
  diaryNumber?: number | null;
}

export interface Student {
  id: string;
  name: string;
  /** Optional custom display color hex for the student's name */
  nameColor?: string;
  classId: string;
  schoolYear: SchoolYear;
  /** Persisted physical diary number in the current class (never recalculated once assigned) */
  diaryNumber?: number | null;
  /** Date of initial school enrollment in YYYY-MM-DD format */
  enrolledAt: string;
  /** Date when the student entered their current class (YYYY-MM-DD) */
  classJoinedAt: string;
  /** Previous class label if transferred into the current class */
  transferredFromClassName: string | null;
  /** Historical classes from which this student was cut via internal class transfer */
  previousClasses: ClassTransferRecord[];
  createdAt: string;
  documents: Record<DocumentKey, DocumentRecord>;
  status: {
    suportePedagogico: StatusRecord;
    progressaoParcial: PartialProgressionStatusRecord;
    transferido: TransferStatusRecord;
    deixouDeFrequentar: StatusRecord;
  };
  history: AuditEntry[];
}

export interface RosterItem {
  key: string;
  student: Student;
  classId: string;
  isCut: boolean;
  joinedAt: string;
  cutAt: string | null;
  movedToClassName: string | null;
  transferredFromClassName: string | null;
  /** Physical diary number (null up to Feb 15 of the school year) */
  diaryNumber: number | null;
}

export interface SchoolClass {
  id: string;
  name: string;
  shift: 'Manhã' | 'Tarde' | 'Integral' | 'Noite';
  schoolYear: SchoolYear;
  /** Optional custom tag color hex for this class */
  color?: string;
  /** High-water mark so freed diary numbers are never reused */
  nextDiaryNumber?: number;
  createdAt: string;
}

export interface SchoolDatabase {
  version: number;
  savedAt?: string;
  appearance?: AppAppearance;
  classes: SchoolClass[];
  students: Student[];
}

export type FilterMode =
  | 'all'
  | 'pending'
  | 'complete'
  | 'afterMay'
  | 'suportePedagogico'
  | 'progressaoParcial'
  | 'transferido'
  | 'deixouDeFrequentar';

export type SortMode = 'nameAsc' | 'nameDesc' | 'diaryNumber' | 'enrolledDesc' | 'pendingFirst';

export type WorkspaceView = 'ledger' | 'spreadsheet';

