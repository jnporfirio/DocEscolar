
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Palette,
  Printer,
  RotateCcw,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AppAppearance,
  MAX_STUDENTS_PER_YEAR,
  SchoolClass,
  SchoolDatabase,
  SchoolYear,
  Student,
} from '../types/school';
import {
  formatDateBR,
  getDefaultDateForYear,
  normalizeEntityKey,
  requiresBoletimAnterior,
  sanitizeStudentName,
  validateTransferDate,
} from '../utils/schoolRules';
import {
  exportAutoBackupJSON,
  exportBackupJSON,
  exportToCSV,
  exportToExcel,
  parseBackupJSONWithWarnings,
} from '../utils/exportData';
import { saveFile, saveResultMessage } from '../utils/downloadFile';
import { exportToPDF } from '../utils/pdfGenerator';
import { APP_VERSION_LABEL } from '../utils/appInfo';
import {
  ACCENT_SWATCHES,
  DEFAULT_APPEARANCE,
  ENTITY_COLOR_SWATCHES,
  THEME_PRESETS,
} from '../utils/themes';
import {
  ACCEPTED_STUDENT_IMPORT_EXTENSIONS,
  MAX_IMPORT_FILE_SIZE_BYTES,
  extractStudentsFromFile,
} from '../utils/studentFileImport';

interface StudentModalProps {
  open: boolean;
  schoolYear: SchoolYear;
  classesForYear: SchoolClass[];
  existingStudentsInYear: Student[];
  currentYearStudentCount: number;
  defaultClassId: string;
  editingStudent?: Student | null;
  onClose: () => void;
  onSaveSingle: (payload: {
    name: string;
    classId: string;
    enrolledAt: string;
    nameColor?: string;
  }) => void;
  onSaveBulk: (payload: { names: string[]; classId: string; enrolledAt: string }) => void;
}

export const StudentModal: React.FC<StudentModalProps> = ({
  open,
  schoolYear,
  classesForYear,
  existingStudentsInYear,
  currentYearStudentCount,
  defaultClassId,
  editingStudent,
  onClose,
  onSaveSingle,
  onSaveBulk,
}) => {
  const [mode, setMode] = useState<'single' | 'bulk' | 'file'>('single');
  const [name, setName] = useState('');
  const [nameColor, setNameColor] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [importText, setImportText] = useState('');
  const [importMeta, setImportMeta] = useState<{
    fileName: string;
    sourceLabel: string;
    warnings: string[];
  } | null>(null);
  const [importingFile, setImportingFile] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [classId, setClassId] = useState(defaultClassId);
  const [enrolledAt, setEnrolledAt] = useState(getDefaultDateForYear(schoolYear));
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const prevOpenRef = useRef(false);
  const prevEditIdRef = useRef<string | null>(null);

  useEffect(() => {
    const editId = editingStudent?.id ?? null;
    const justOpened = open && !prevOpenRef.current;
    const editTargetChanged = open && editId !== prevEditIdRef.current;
    prevOpenRef.current = open;
    prevEditIdRef.current = editId;

    if (!justOpened && !editTargetChanged) return;

    if (editingStudent) {
      setMode('single');
      setName(editingStudent.name);
      setNameColor(editingStudent.nameColor || '');
      setClassId(editingStudent.classId);
      setEnrolledAt(editingStudent.enrolledAt);
    } else {
      setMode('single');
      setName('');
      setNameColor('');
      setBulkText('');
      setImportText('');
      setImportMeta(null);
      setImportingFile(false);
      setIsDraggingFile(false);
      setClassId(defaultClassId || classesForYear[0]?.id || '');
      setEnrolledAt(getDefaultDateForYear(schoolYear));
    }
    setError('');
    setTimeout(() => inputRef.current?.focus(), 40);
  }, [open, editingStudent, defaultClassId, classesForYear, schoolYear]);

  if (!open) return null;

  const remainingSlots = Math.max(0, MAX_STUDENTS_PER_YEAR - currentYearStudentCount);
  const existingKeysInClass = new Set(
    existingStudentsInYear
      .filter((s) => s.classId === classId && s.id !== editingStudent?.id)
      .map((s) => normalizeEntityKey(s.name))
  );

  const filterNewUniqueNames = (rawLines: string[]) => {
    const seen = new Set<string>();
    const uniqueNew: string[] = [];
    let alreadyInClassCount = 0;
    let duplicateInListCount = 0;

    for (const raw of rawLines) {
      const cleaned = sanitizeStudentName(raw);
      if (!cleaned) continue;
      const key = normalizeEntityKey(cleaned);
      if (!key) continue;
      if (existingKeysInClass.has(key)) {
        alreadyInClassCount += 1;
        continue;
      }
      if (seen.has(key)) {
        duplicateInListCount += 1;
        continue;
      }
      seen.add(key);
      uniqueNew.push(cleaned);
    }
    return { uniqueNew, alreadyInClassCount, duplicateInListCount };
  };

  const bulkSummary = filterNewUniqueNames(bulkText.split(/\r?\n/));
  const importSummary = filterNewUniqueNames(importText.split(/\r?\n/));
  const activeSummary = mode === 'file' ? importSummary : bulkSummary;
  const activeMultiNames = activeSummary.uniqueNew;
  const afterMay = requiresBoletimAnterior(enrolledAt);
  const afterFeb15 = enrolledAt > `${schoolYear}-02-15`;

  const processImportedFile = async (file: File) => {
    setError('');
    if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
      setImportMeta(null);
      setImportText('');
      setError(
        `Arquivo muito grande (${(file.size / (1024 * 1024)).toFixed(1)} MB). O limite máximo para importação é 10 MB.`
      );
      return;
    }
    setImportingFile(true);
    try {
      const result = await extractStudentsFromFile(file);
      setImportMeta({
        fileName: result.fileName,
        sourceLabel: result.sourceLabel,
        warnings: result.warnings,
      });
      setImportText(result.names.join('\n'));
      if (result.names.length === 0) {
        setError(
          result.warnings[0] ||
            'Nenhum nome de aluno foi encontrado neste arquivo. Verifique se o documento contém texto selecionável.'
        );
      }
    } catch (err) {
      setImportMeta(null);
      setImportText('');
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler este arquivo. Tente salvar como .xlsx, .docx ou .pdf.'
      );
    } finally {
      setImportingFile(false);
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      await processImportedFile(file);
    } finally {
      inputEl.value = '';
    }
  };

  const handleImportDrop = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (importingFile) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processImportedFile(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId) {
      setError('Selecione uma turma.');
      return;
    }
    if (!enrolledAt) {
      setError('Informe o dia de matrícula.');
      return;
    }

    if (mode === 'single' || editingStudent) {
      const cleaned = sanitizeStudentName(name);
      if (!cleaned) {
        setError('Informe o nome completo do aluno.');
        return;
      }
      if (existingKeysInClass.has(normalizeEntityKey(cleaned))) {
        setError(`Já existe um aluno chamado "${cleaned}" cadastrado nesta turma.`);
        return;
      }
      if (!editingStudent && remainingSlots <= 0) {
        setError(
          `O ano letivo ${schoolYear} atingiu o limite de ${MAX_STUDENTS_PER_YEAR.toLocaleString('pt-BR')} alunos.`
        );
        return;
      }
      onSaveSingle({
        name: cleaned,
        classId,
        enrolledAt,
        nameColor: nameColor || undefined,
      });
      onClose();
      return;
    }

    if (activeMultiNames.length === 0) {
      if (activeSummary.alreadyInClassCount > 0) {
        setError(
          `Todos os ${activeSummary.alreadyInClassCount} nome(s) encontrados já estão cadastrados nesta turma.`
        );
      } else {
        setError(
          mode === 'file'
            ? 'Selecione um arquivo Excel, Word ou PDF com os nomes dos alunos.'
            : 'Cole ou digite pelo menos um nome de aluno (um por linha).'
        );
      }
      return;
    }
    if (activeMultiNames.length > remainingSlots) {
      setError(
        `Foram detectados ${activeMultiNames.length} novos nomes, mas restam apenas ${remainingSlots.toLocaleString('pt-BR')} vaga(s) no limite de ${MAX_STUDENTS_PER_YEAR.toLocaleString('pt-BR')} alunos para ${schoolYear}.`
      );
      return;
    }

    onSaveBulk({ names: activeMultiNames, classId, enrolledAt });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-modal-title"
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl border theme-surface p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="student-modal-title" className="text-lg font-semibold text-slate-900">
              {editingStudent
                ? 'Editar cadastro do aluno'
                : `Cadastrar aluno — Ano ${schoolYear}`}
            </h2>
            {!editingStudent && (
              <p className="mt-0.5 text-xs text-slate-500">
                Capacidade de {schoolYear}:{' '}
                <span className="font-mono tabular-nums font-medium text-slate-700">
                  {currentYearStudentCount.toLocaleString('pt-BR')}/
                  {MAX_STUDENTS_PER_YEAR.toLocaleString('pt-BR')}
                </span>{' '}
                alunos ({remainingSlots.toLocaleString('pt-BR')} disponíveis).
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Fechar janela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!editingStudent && (
          <div className="mt-4 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('single');
                setError('');
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                mode === 'single'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Um aluno</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('bulk');
                setError('');
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                mode === 'bulk'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Em lote (lista)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('file');
                setError('');
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                mode === 'file'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Excel / Word / PDF</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {mode === 'single' || editingStudent ? (
            <>
              <div>
                <label htmlFor="student-name" className="block text-sm font-medium text-slate-700">
                  Nome completo do aluno
                </label>
                <input
                  ref={inputRef}
                  id="student-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  placeholder="Ex.: Maria Eduarda Silva"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-600 mb-1.5">
                  Cor do nome na listagem (opcional)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {ENTITY_COLOR_SWATCHES.map((sw) => {
                    const active = nameColor === sw.hex;
                    return (
                      <button
                        key={sw.label}
                        type="button"
                        onClick={() => setNameColor(sw.hex)}
                        title={sw.label}
                        className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer ${
                          active ? 'ring-2 ring-offset-1 ring-slate-800 scale-105' : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: sw.hex || '#e2e8f0' }}
                      >
                        {!sw.hex ? (
                          <span className="text-[10px] font-bold text-slate-600">A</span>
                        ) : active ? (
                          <Check className="w-3.5 h-3.5 text-white stroke-[2.75]" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : mode === 'bulk' ? (
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="bulk-names" className="block text-sm font-medium text-slate-700">
                  Lista de nomes (um aluno por linha)
                </label>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {bulkSummary.uniqueNew.length}{' '}
                  {bulkSummary.uniqueNew.length === 1 ? 'novo aluno' : 'novos alunos'}
                </span>
              </div>
              <textarea
                id="bulk-names"
                rows={6}
                value={bulkText}
                onChange={(e) => {
                  setBulkText(e.target.value);
                  setError('');
                }}
                placeholder={
                  'Cole diretamente do Word/Excel (marcadores como "•" e números são limpos automaticamente):\nAline Silva\nAna Souza\nBernardo Lima'
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 leading-relaxed"
              />
              {(bulkSummary.alreadyInClassCount > 0 || bulkSummary.duplicateInListCount > 0) && (
                <p className="mt-1.5 text-[11px] text-amber-800">
                  {bulkSummary.alreadyInClassCount > 0
                    ? `${bulkSummary.alreadyInClassCount} nome(s) já cadastrado(s) nesta turma serão ignorado(s). `
                    : ''}
                  {bulkSummary.duplicateInListCount > 0
                    ? `${bulkSummary.duplicateInListCount} nome(s) repetido(s) na lista serão unificado(s).`
                    : ''}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleImportDrop}
                className={`relative rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                  importingFile ? 'opacity-75 cursor-wait' : 'cursor-pointer'
                } ${
                  isDraggingFile
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-300 bg-slate-50/70 hover:border-blue-500 hover:bg-blue-50/40'
                }`}
              >
                <input
                  ref={importFileInputRef}
                  id="student-import-file-input"
                  type="file"
                  accept={ACCEPTED_STUDENT_IMPORT_EXTENSIONS}
                  disabled={importingFile}
                  onChange={handleImportFileChange}
                  aria-label="Escolher arquivo Excel, Word ou PDF com nomes dos alunos"
                  className="absolute inset-0 z-10 h-full w-full opacity-0 cursor-pointer disabled:cursor-wait"
                />
                <div className="pointer-events-none">
                  <div className="flex items-center justify-center gap-2 text-slate-600">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                    <FileText className="w-5 h-5 text-blue-600" />
                    <FileDown className="w-5 h-5 text-red-600" />
                  </div>
                  <p className="mt-2 text-sm font-medium text-slate-800">
                    {importingFile
                      ? 'Lendo arquivo e extraindo nomes...'
                      : importMeta
                        ? 'Clique ou arraste outro arquivo para substituir'
                        : 'Clique para escolher ou arraste o arquivo aqui'}
                  </p>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{importingFile ? 'Processando...' : 'Selecionar arquivo'}</span>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Aceita <strong>Excel</strong> (.xlsx, .xls, .csv), <strong>Word</strong> (.docx,
                    .doc, .rtf) e <strong>PDF</strong> (.pdf) — máx. 10 MB, 100% offline.
                  </p>
                </div>
              </div>

              {importMeta && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-900">
                    <span className="truncate font-medium">
                      {importMeta.sourceLabel}: <strong>{importMeta.fileName}</strong>
                    </span>
                    <span className="font-mono tabular-nums font-semibold shrink-0">
                      {importSummary.uniqueNew.length}{' '}
                      {importSummary.uniqueNew.length === 1 ? 'novo aluno' : 'novos alunos'}
                    </span>
                  </div>

                  {(importSummary.alreadyInClassCount > 0 ||
                    importSummary.duplicateInListCount > 0) && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 leading-relaxed">
                      {importSummary.alreadyInClassCount > 0
                        ? `${importSummary.alreadyInClassCount} nome(s) já cadastrado(s) nesta turma serão ignorado(s). `
                        : ''}
                      {importSummary.duplicateInListCount > 0
                        ? `${importSummary.duplicateInListCount} nome(s) repetido(s) no arquivo serão ignorado(s).`
                        : ''}
                    </div>
                  )}

                  {importMeta.warnings.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 leading-relaxed">
                      {importMeta.warnings.join(' ')}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="imported-names-review"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Revise os nomes extraídos antes de cadastrar (você pode editar ou apagar linhas):
                    </label>
                    <textarea
                      id="imported-names-review"
                      rows={5}
                      value={importText}
                      onChange={(e) => {
                        setImportText(e.target.value);
                        setError('');
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 leading-relaxed"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="student-class" className="block text-sm font-medium text-slate-700">
                Turma ({schoolYear})
              </label>
              <select
                id="student-class"
                value={classId}
                disabled={Boolean(editingStudent)}
                onChange={(e) => setClassId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              >
                {classesForYear.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} ({cls.shift})
                  </option>
                ))}
              </select>
              {editingStudent && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Para mudar de turma mantendo o histórico cortado, use{' '}
                  <strong>Transferir de turma</strong>.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="student-date" className="block text-sm font-medium text-slate-700">
                Dia de matrícula / inclusão
              </label>
              <input
                id="student-date"
                type="date"
                min={`${schoolYear}-01-01`}
                max={`${schoolYear}-12-31`}
                value={enrolledAt}
                onChange={(e) => setEnrolledAt(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>
          </div>

          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed space-y-1 ${
              afterMay
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <div>
              {afterMay ? (
                <span>
                  <strong>Matrícula a partir de maio:</strong> o item{' '}
                  <strong>Boletim escolar</strong> é obrigatório (7 obrigatórios + Foto 3x4
                  opcional).
                </span>
              ) : (
                <span>
                  Matrícula até abril: 6 documentos obrigatórios (Protocolo, Certidão, RG, CPF,
                  Comprovante de residência e Histórico Escolar) + Foto 3x4 opcional.
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-600">
              {afterFeb15 ? (
                <span>
                  <strong>Inclusão após 15/02:</strong> entra em ordem alfabética na listagem, mas
                  recebe o próximo maior número do diário físico.
                </span>
              ) : (
                <span>
                  Inclusão até 15/02: sem número até 15/02; após essa data entra na numeração
                  alfabética inicial da turma.
                </span>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={importingFile}
              className="rounded-lg theme-accent-btn px-4 py-2 text-sm font-medium disabled:opacity-60 cursor-pointer"
            >
              {editingStudent
                ? 'Salvar alterações'
                : mode === 'file'
                  ? `Importar ${importSummary.uniqueNew.length || ''} aluno(s)`
                  : mode === 'bulk'
                    ? `Cadastrar ${bulkSummary.uniqueNew.length || ''} aluno(s)`
                    : 'Cadastrar aluno'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface TransferClassModalProps {
  open: boolean;
  student: Student | null;
  classesForYear: SchoolClass[];
  existingStudentsInYear: Student[];
  onClose: () => void;
  onConfirmTransfer: (studentId: string, targetClassId: string, transferDate: string) => void;
}

export const TransferClassModal: React.FC<TransferClassModalProps> = ({
  open,
  student,
  classesForYear,
  existingStudentsInYear,
  onClose,
  onConfirmTransfer,
}) => {
  const [targetClassId, setTargetClassId] = useState('');
  const [transferDate, setTransferDate] = useState('');
  const [error, setError] = useState('');

  const availableTargets = student
    ? classesForYear.filter((c) => c.id !== student.classId)
    : [];
  const currentClass = student
    ? classesForYear.find((c) => c.id === student.classId) ?? null
    : null;

  useEffect(() => {
    if (!open || !student) return;
    const firstTarget = classesForYear.find((c) => c.id !== student.classId);
    setTargetClassId(firstTarget?.id ?? '');
    const defaultDate = getDefaultDateForYear(student.schoolYear);
    const minEntry = student.classJoinedAt || student.enrolledAt;
    setTransferDate(defaultDate < minEntry ? minEntry : defaultDate);
    setError('');
  }, [open, student, classesForYear]);

  if (!open || !student) return null;

  const minAllowedDate =
    (student.classJoinedAt || student.enrolledAt) > `${student.schoolYear}-01-01`
      ? student.classJoinedAt || student.enrolledAt
      : `${student.schoolYear}-01-01`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetClassId) {
      setError('Escolha a nova turma de destino.');
      return;
    }
    const dateValidationError = validateTransferDate(transferDate, student);
    if (dateValidationError) {
      setError(dateValidationError);
      return;
    }
    const studentKey = normalizeEntityKey(student.name);
    const hasDuplicateInTarget = existingStudentsInYear.some(
      (s) =>
        s.id !== student.id &&
        s.classId === targetClassId &&
        normalizeEntityKey(s.name) === studentKey
    );
    if (hasDuplicateInTarget) {
      setError(`Já existe um aluno chamado "${student.name}" na turma de destino.`);
      return;
    }
    onConfirmTransfer(student.id, targetClassId, transferDate);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-class-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border theme-surface p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <ArrowRightLeft className="w-5 h-5 theme-accent-text shrink-0 mt-0.5" />
            <div>
              <h2 id="transfer-class-modal-title" className="text-lg font-semibold text-slate-900">
                Transferir de turma
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">{student.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Fechar janela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            Turma atual:{' '}
            <strong>
              {currentClass ? `${currentClass.name} (${currentClass.shift})` : 'Sem turma'}
            </strong>
          </div>

          <div>
            <label htmlFor="target-class" className="block text-sm font-medium text-slate-700">
              Nova turma ({student.schoolYear})
            </label>
            <select
              id="target-class"
              value={targetClassId}
              onChange={(e) => {
                setTargetClassId(e.target.value);
                setError('');
              }}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            >
              {availableTargets.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.shift})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="transfer-date" className="block text-sm font-medium text-slate-700">
              Data da transferência (corte / inclusão)
            </label>
            <input
              id="transfer-date"
              type="date"
              min={minAllowedDate}
              max={`${student.schoolYear}-12-31`}
              value={transferDate}
              onChange={(e) => {
                setTransferDate(e.target.value);
                setError('');
              }}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 leading-relaxed">
            Na turma <strong>{currentClass?.name ?? 'anterior'}</strong>, o nome ficará{' '}
            <span className="line-through">cortado</span> com o registro{' '}
            <strong>Cortado da turma em {formatDateBR(transferDate)}</strong>. Na nova turma, o nome
            será incluído em ordem alfabética com a data <strong>{formatDateBR(transferDate)}</strong>.
          </div>

          {error && <p className="text-xs font-medium text-red-700">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg theme-accent-btn px-4 py-2 text-sm font-medium cursor-pointer"
            >
              Confirmar transferência
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ClassModalProps {
  open: boolean;
  schoolYear: SchoolYear;
  existingClassesInYear: SchoolClass[];
  editingClass?: SchoolClass | null;
  onClose: () => void;
  onSave: (payload: { name: string; shift: SchoolClass['shift']; color?: string }) => void;
}

export const ClassModal: React.FC<ClassModalProps> = ({
  open,
  schoolYear,
  existingClassesInYear,
  editingClass,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [shift, setShift] = useState<SchoolClass['shift']>('Manhã');
  const [color, setColor] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (editingClass) {
      setName(editingClass.name);
      setShift(editingClass.shift);
      setColor(editingClass.color || '');
    } else {
      setName('');
      setShift('Manhã');
      setColor('');
    }
    setError('');
    setTimeout(() => inputRef.current?.focus(), 40);
  }, [open, editingClass]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Digite o nome da turma (ex.: 601).');
      return;
    }
    const targetKey = normalizeEntityKey(trimmed);
    const duplicateClass = existingClassesInYear.some(
      (c) =>
        c.id !== editingClass?.id &&
        normalizeEntityKey(c.name) === targetKey &&
        c.shift === shift
    );
    if (duplicateClass) {
      setError(`Já existe uma turma "${trimmed}" no turno ${shift} em ${schoolYear}.`);
      return;
    }
    onSave({ name: trimmed, shift, color: color || undefined });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-modal-title"
    >
      <div className="w-full max-w-sm rounded-xl border theme-surface p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4">
          <h2 id="class-modal-title" className="text-lg font-semibold text-slate-900">
            {editingClass ? 'Editar turma' : `Nova turma — ${schoolYear}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Fechar janela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="class-name" className="block text-sm font-medium text-slate-700">
              Nome da turma
            </label>
            <input
              ref={inputRef}
              id="class-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Ex.: 601"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div>
            <label htmlFor="class-shift" className="block text-sm font-medium text-slate-700">
              Turno
            </label>
            <select
              id="class-shift"
              value={shift}
              onChange={(e) => setShift(e.target.value as SchoolClass['shift'])}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            >
              <option value="Manhã">Manhã</option>
              <option value="Tarde">Tarde</option>
              <option value="Integral">Integral</option>
              <option value="Noite">Noite</option>
            </select>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">
              Cor da turma (identificação visual)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {ENTITY_COLOR_SWATCHES.map((sw) => {
                const active = color === sw.hex;
                return (
                  <button
                    key={sw.label}
                    type="button"
                    onClick={() => setColor(sw.hex)}
                    title={sw.label}
                    className={`h-7 w-7 rounded-full border flex items-center justify-center cursor-pointer ${
                      active ? 'ring-2 ring-offset-2 ring-slate-800 scale-105' : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: sw.hex || '#e2e8f0' }}
                  >
                    {!sw.hex ? (
                      <span className="text-[10px] font-semibold text-slate-600">—</span>
                    ) : active ? (
                      <Check className="w-3.5 h-3.5 text-white stroke-[2.75]" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {error && <p className="text-xs font-medium text-red-700">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg theme-accent-btn px-4 py-2 text-sm font-medium cursor-pointer"
            >
              {editingClass ? 'Salvar' : 'Criar turma'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AppearanceModalProps {
  open: boolean;
  appearance: AppAppearance;
  onChangeAppearance: (next: AppAppearance) => void;
  onClose: () => void;
}

export const AppearanceModal: React.FC<AppearanceModalProps> = ({
  open,
  appearance,
  onChangeAppearance,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="appearance-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border theme-surface p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Palette className="w-5 h-5 theme-accent-text shrink-0 mt-0.5" />
            <div>
              <h2 id="appearance-modal-title" className="text-lg font-semibold text-slate-900">
                Aparência e cores do aplicativo
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Escolha o tema da tela e a cor dos botões. Você também pode definir cores próprias
                para cada turma e para o nome de cada aluno.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Fechar janela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              Tema de fundo do aplicativo
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const selected = appearance.themePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onChangeAppearance({
                        themePreset: preset.id,
                        accentColor: preset.defaultAccent,
                      })
                    }
                    className={`flex items-center gap-3 rounded-lg border p-3 text-left cursor-pointer ${
                      selected
                        ? 'border-blue-600 ring-2 ring-blue-600/20 bg-white'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div
                      className="flex h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-300"
                      aria-hidden="true"
                    >
                      <span className="w-3.5 h-full" style={{ backgroundColor: preset.sidebarBg }} />
                      <span className="flex-1 h-full flex flex-col">
                        <span className="h-3 w-full" style={{ backgroundColor: preset.defaultAccent }} />
                        <span className="flex-1 w-full" style={{ backgroundColor: preset.bg }} />
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {preset.name}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug">
                        {preset.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              Cor de destaque (botões e seleção)
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {ACCENT_SWATCHES.map((sw) => {
                const active = appearance.accentColor.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() =>
                      onChangeAppearance({ ...appearance, accentColor: sw.hex })
                    }
                    title={sw.label}
                    className={`h-8 w-8 rounded-full border border-white shadow-sm flex items-center justify-center cursor-pointer ${
                      active ? 'ring-2 ring-offset-2 ring-slate-800 scale-105' : ''
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  >
                    {active && <Check className="w-4 h-4 text-white stroke-[2.75]" />}
                  </button>
                );
              })}

              <label
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50"
                title="Escolher qualquer cor personalizada"
              >
                <input
                  type="color"
                  value={appearance.accentColor}
                  onChange={(e) =>
                    onChangeAppearance({ ...appearance, accentColor: e.target.value })
                  }
                  className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                />
                <span>Outra cor</span>
              </label>
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onChangeAppearance(DEFAULT_APPEARANCE)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Voltar ao padrão</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg theme-accent-btn px-4 py-2 text-sm font-medium cursor-pointer"
          >
            Pronto
          </button>
        </div>
      </div>
    </div>
  );
};

interface ExportModalProps {
  open: boolean;
  db: SchoolDatabase;
  selectedYear: SchoolYear;
  selectedClass: SchoolClass | null;
  onClose: () => void;
  onImportBackup: (newDb: SchoolDatabase, warnings: string[]) => void;
  onClearYearStudents: (year: SchoolYear) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  db,
  selectedYear,
  selectedClass,
  onClose,
  onImportBackup,
  onClearYearStudents,
}) => {
  const [scope, setScope] = useState<'class' | 'year' | 'allYears'>(
    selectedClass ? 'class' : 'year'
  );
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [exportingExcel, setExportingExcel] = useState(false);
  const [downloadingSource, setDownloadingSource] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    db: SchoolDatabase;
    warnings: string[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setScope(selectedClass ? 'class' : 'year');
      setFeedback(null);
      setConfirmClear(false);
      setPendingRestore(null);
    }
  }, [open, selectedClass]);

  if (!open) return null;

  const yearStudents = db.students.filter((s) => s.schoolYear === selectedYear);
  const classStudents = selectedClass
    ? yearStudents.filter(
        (s) =>
          s.classId === selectedClass.id ||
          s.previousClasses.some((p) => p.classId === selectedClass.id)
      )
    : [];

  const targetStudents =
    scope === 'class' && selectedClass
      ? yearStudents
      : scope === 'year'
        ? yearStudents
        : db.students;

  const targetClasses =
    scope === 'allYears'
      ? db.classes
      : db.classes.filter((c) => c.schoolYear === selectedYear);

  const scopeLabel =
    scope === 'class' && selectedClass
      ? `${selectedYear}-${selectedClass.name}`
      : scope === 'year'
        ? `ano-${selectedYear}`
        : '2027-2040';

  const titleSubtitle =
    scope === 'class' && selectedClass
      ? `Turma ${selectedClass.name} (${selectedClass.shift}) · Ano Letivo ${selectedYear}`
      : scope === 'year'
        ? `Todas as turmas · Ano Letivo ${selectedYear}`
        : 'Todos os anos letivos (2027–2040)';

  const countInScope =
    scope === 'class' && selectedClass
      ? classStudents.length
      : scope === 'year'
        ? yearStudents.length
        : db.students.length;

  const handleExcel = async () => {
    if (countInScope === 0) {
      setFeedback({ type: 'error', text: 'Não há alunos neste recorte para exportar.' });
      return;
    }
    setExportingExcel(true);
    try {
      const tabMode = scope === 'class' ? 'none' : scope === 'year' ? 'byClass' : 'byYear';
      const result = await exportToExcel(
        targetStudents,
        targetClasses,
        scopeLabel,
        tabMode,
        scope === 'class' ? selectedClass : null
      );
      if (result.status === 'cancelled') {
        setFeedback({ type: 'error', text: 'Salvamento cancelado. Nada foi exportado.' });
        return;
      }
      setFeedback({
        type: 'success',
        text: `Planilha Excel (.xlsx) com ${countInScope} registro(s). ${saveResultMessage(result, 'Planilha')}`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Não foi possível gerar a planilha Excel.' });
    } finally {
      setExportingExcel(false);
    }
  };

  const handleCSV = async () => {
    if (countInScope === 0) {
      setFeedback({ type: 'error', text: 'Não há alunos neste recorte para exportar.' });
      return;
    }
    const result = await exportToCSV(
      targetStudents,
      targetClasses,
      scopeLabel,
      scope === 'class' ? selectedClass : null
    );
    if (result === null) {
      setFeedback({ type: 'error', text: 'Não há alunos neste recorte para exportar.' });
      return;
    }
    if (result.status === 'cancelled') {
      setFeedback({ type: 'error', text: 'Salvamento cancelado. Nada foi exportado.' });
      return;
    }
    setFeedback({
      type: 'success',
      text: `Arquivo CSV (padrão Excel Brasil) com ${countInScope} registro(s). ${saveResultMessage(result, 'Arquivo CSV')}`,
    });
  };

  const handleDirectPDF = async () => {
    if (countInScope === 0) {
      setFeedback({ type: 'error', text: 'Não há alunos neste recorte para salvar em PDF.' });
      return;
    }
    const result = await exportToPDF({
      students: targetStudents,
      classes: targetClasses,
      titleSubtitle,
      scopeLabel,
      accentColor: db.appearance?.accentColor || '#1d4ed8',
      specificClass: scope === 'class' ? selectedClass : null,
    });
    if (result.status === 'cancelled') {
      setFeedback({ type: 'error', text: 'Salvamento cancelado. Nada foi exportado.' });
      return;
    }
    setFeedback({
      type: 'success',
      text: `Arquivo PDF com ${countInScope} registro(s). ${saveResultMessage(result, 'Arquivo PDF')}`,
    });
  };

  const handleJSON = async () => {
    const result = await exportBackupJSON(db);
    if (result.status === 'cancelled') {
      setFeedback({ type: 'error', text: 'Salvamento cancelado. Backup não foi salvo.' });
      return;
    }
    setFeedback({
      type: 'success',
      text: `Backup completo (2027–2040). ${saveResultMessage(result, 'Backup')}`,
    });
  };

  // Baixa o código-fonte completo do projeto (.txt). O arquivo é gerado
  // automaticamente antes do build (scripts/generate-source-txt.mjs) e vai
  // junto na pasta dist/. No .exe abre a janelinha do Windows para escolher
  // onde salvar; no navegador baixa normal. Se o usuário cancelar a
  // janelinha, nada acontece (sem erro). Se o download falhar, mostra o
  // erro em vez de ficar sem fazer nada.
  const handleDownloadSource = async () => {
    setDownloadingSource(true);
    try {
      const res = await fetch('/docescolar-codigo-completo.txt');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      if (blob.size === 0) {
        throw new Error('arquivo vazio');
      }
      const result = await saveFile({
        filename: 'docescolar-codigo-completo-v1.4.0.txt',
        data: blob,
        title: 'Salvar código-fonte do DocEscolar',
        filterName: 'Arquivo de texto',
        extensions: ['txt'],
      });
      if (result.status === 'cancelled') {
        setFeedback({ type: 'error', text: 'Salvamento cancelado. Código-fonte não foi baixado.' });
        return;
      }
      setFeedback({
        type: 'success',
        text: `Código-fonte completo (docescolar-codigo-completo-v1.4.0.txt). ${saveResultMessage(result, 'Código-fonte')}`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível baixar o código-fonte. Feche e abra o aplicativo novamente; se o erro continuar, gere o arquivo de novo com "npm run build" antes de abrir o aplicativo.',
      });
    } finally {
      setDownloadingSource(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { db: restored, warnings } = parseBackupJSONWithWarnings(text);
      setConfirmClear(false);
      setFeedback(null);
      setPendingRestore({ fileName: file.name, db: restored, warnings });
    } catch (err) {
      setPendingRestore(null);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível ler o arquivo de backup.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    let backupNotice = '';
    if (db.classes.length > 0 || db.students.length > 0) {
      // Backup de segurança ANTES de restaurar: se o usuário cancelar
      // a janelinha de salvar, a restauração NÃO acontece.
      const { result, filename } = await exportAutoBackupJSON(db, 'restaurar');
      if (result.status === 'cancelled') {
        setFeedback({
          type: 'error',
          text: 'Restauração cancelada: o backup de segurança não foi salvo, então nada foi alterado.',
        });
        return;
      }
      backupNotice =
        result.status === 'saved'
          ? ` Cópia de segurança salva em ${filename}.`
          : ` Cópia de segurança baixada (${filename}).`;
    }
    onImportBackup(pendingRestore.db, pendingRestore.warnings);
    setFeedback({
      type: 'success',
      text: `Backup restaurado: ${pendingRestore.db.classes.length} turma(s) e ${pendingRestore.db.students.length} aluno(s).${backupNotice}`,
    });
    setPendingRestore(null);
  };

  const handleConfirmClearYear = async () => {
    let backupNotice = '';
    if (yearStudents.length > 0) {
      // Backup de segurança ANTES de limpar: se o usuário cancelar
      // a janelinha de salvar, a limpeza NÃO acontece.
      const { result, filename } = await exportAutoBackupJSON(db, 'limpar');
      if (result.status === 'cancelled') {
        setFeedback({
          type: 'error',
          text: 'Limpeza cancelada: o backup de segurança não foi salvo, então nada foi apagado.',
        });
        return;
      }
      backupNotice =
        result.status === 'saved'
          ? ` Backup automático salvo em ${filename}.`
          : ` Backup automático baixado (${filename}).`;
    }
    onClearYearStudents(selectedYear);
    setConfirmClear(false);
    setFeedback({
      type: 'success',
      text: `${yearStudents.length} aluno(s) de ${selectedYear} removidos.${backupNotice}`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border theme-surface p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="export-modal-title" className="text-lg font-semibold text-slate-900">
              Exportar dados e backup (2027–2040)
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Salve diretamente em PDF, Excel, CSV ou faça uma cópia de segurança local.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Fechar janela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5">
          <span className="block text-xs font-medium text-slate-600 mb-2">
            Recorte dos registros para PDF / Excel / CSV:
          </span>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {selectedClass && (
              <button
                type="button"
                onClick={() => setScope('class')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  scope === 'class'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {selectedClass.name} ({classStudents.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setScope('year')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                scope === 'year'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ano {selectedYear} ({yearStudents.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('allYears')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                scope === 'allYears'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todos os anos 2027–2040 ({db.students.length})
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleDirectPDF}
            className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left hover:border-red-300 hover:bg-red-50/40 cursor-pointer"
          >
            <FileDown className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Salvar PDF (.pdf)</div>
              <div className="mt-0.5 text-xs text-slate-500">
                Baixa diretamente com abas exclusivas para Suporte Pedagógico e Progressão Parcial.
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={exportingExcel}
            onClick={handleExcel}
            className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left hover:border-blue-300 hover:bg-blue-50/40 disabled:opacity-60 cursor-pointer"
          >
            <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {exportingExcel ? 'Gerando Excel...' : 'Planilha Excel (.xlsx)'}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                Inclui nº do diário, alunos cortados, datas de inclusão e entregas.
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={handleCSV}
            className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left hover:border-blue-300 hover:bg-blue-50/40 cursor-pointer"
          >
            <FileText className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Arquivo CSV (.csv)</div>
              <div className="mt-0.5 text-xs text-slate-500">
                Formato Excel Brasil (UTF-8 separado por ponto e vírgula).
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={handleJSON}
            className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left hover:border-blue-300 hover:bg-blue-50/40 cursor-pointer"
          >
            <Download className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Backup completo (.json)</div>
              <div className="mt-0.5 text-xs text-slate-500">
                Salva todos os anos (2027–2040) e suas cores para restaurar em outro PC.
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={handleDownloadSource}
            disabled={downloadingSource}
            className="sm:col-span-2 flex items-start gap-3 rounded-lg border border-slate-300 bg-slate-50/70 p-3.5 text-left hover:border-slate-400 hover:bg-slate-100/70 disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {downloadingSource
                  ? 'Baixando código-fonte...'
                  : 'Baixar código-fonte completo do projeto (.txt)'}
              </div>
              <div className="mt-0.5 text-xs text-slate-600">
                Arquivo .txt único com todos os arquivos originais do projeto (React, TypeScript,
                CSS e configurações) atualizados.
              </div>
            </div>
          </button>
        </div>

        {pendingRestore && (
          <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
            <div className="font-semibold text-sm text-amber-900">
              Confirmar restauração de backup?
            </div>
            <p className="leading-relaxed">
              Arquivo: <strong>{pendingRestore.fileName}</strong>.
              <br />
              Os dados atuais (<strong>{db.classes.length} turma(s)</strong> e{' '}
              <strong>{db.students.length} aluno(s)</strong>) serão substituídos por{' '}
              <strong>{pendingRestore.db.classes.length} turma(s)</strong> e{' '}
              <strong>{pendingRestore.db.students.length} aluno(s)</strong>.
            </p>
            {(db.classes.length > 0 || db.students.length > 0) && (
              <p className="text-[11px] text-amber-800">
                Um backup automático da base atual será baixado antes de aplicar a restauração.
              </p>
            )}
            {pendingRestore.warnings.length > 0 && (
              <div className="rounded border border-amber-300/80 bg-white/80 px-2.5 py-1.5 text-[11px] text-amber-900">
                {pendingRestore.warnings.join(' ')}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="rounded-md bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 cursor-pointer"
              >
                Confirmar e restaurar
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap overflow-hidden">
              <Upload className="w-3.5 h-3.5" />
              <span>Restaurar backup</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                onClose();
                setTimeout(() => window.print(), 120);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </button>
          </div>

          {!confirmClear ? (
            <button
              type="button"
              disabled={yearStudents.length === 0}
              onClick={() => {
                setPendingRestore(null);
                setConfirmClear(true);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar alunos de {selectedYear} ({yearStudents.length})
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
              <span className="text-xs text-red-800 font-medium">
                Apagar {yearStudents.length} aluno(s) de {selectedYear}? (Backup automático será
                baixado antes)
              </span>
              <button
                type="button"
                onClick={handleConfirmClearYear}
                className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-4 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Carimbo da versão: o usuário vê na hora qual versão está aberta. */}
        <p className="mt-4 text-center text-[11px] text-slate-400">{APP_VERSION_LABEL}</p>
      </div>
    </div>
  );
};
