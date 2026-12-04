
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, Check, Clock, Lock, Pencil, Trash2, X } from 'lucide-react';
import { DocumentKey, RosterItem, SchoolClass, StatusKey, Student } from '../types/school';
import {
  formatDateBR,
  formatDateTimeBR,
  getApplicableDocuments,
  getDocumentProgress,
  getStudentInitials,
  requiresBoletimAnterior,
} from '../utils/schoolRules';
import { ENTITY_COLOR_SWATCHES } from '../utils/themes';

interface StudentDetailPanelProps {
  rosterItem: RosterItem | null;
  schoolClass: SchoolClass | undefined;
  canTransferClass: boolean;
  onToggleDocument: (studentId: string, docKey: DocumentKey) => void;
  onToggleStatus: (studentId: string, statusKey: StatusKey) => void;
  onConfirmTransferStatus: (studentId: string, destination: string) => void;
  onUpdatePartialProgressionSubjects: (studentId: string, subjects: string) => void;
  onUpdateTransferDestination: (studentId: string, destination: string) => void;
  onChangeStudentColor: (studentId: string, color: string) => void;
  onOpenTransferClass: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onDeleteStudent: (studentId: string) => void;
  /** Set by App after the 1st "Excluir" click downloaded the safety backup. */
  pendingDeleteStudentId?: string | null;
  onCloseMobile?: () => void;
}

const StudentDetailPanelComponent: React.FC<StudentDetailPanelProps> = ({
  rosterItem,
  schoolClass,
  canTransferClass,
  onToggleDocument,
  onToggleStatus,
  onConfirmTransferStatus,
  onUpdatePartialProgressionSubjects,
  onUpdateTransferDestination,
  onChangeStudentColor,
  onOpenTransferClass,
  onEditStudent,
  onDeleteStudent,
  pendingDeleteStudentId,
  onCloseMobile,
}) => {
  const student = rosterItem?.student ?? null;
  const isCut = rosterItem?.isCut ?? false;
  const [subjectsDraft, setSubjectsDraft] = useState('');
  const [subjectsSavedNotice, setSubjectsSavedNotice] = useState(false);
  const [destinationDraft, setDestinationDraft] = useState('');
  const [destinationSavedNotice, setDestinationSavedNotice] = useState(false);
  const [pendingTransferOpen, setPendingTransferOpen] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [statusConflictNotice, setStatusConflictNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const subjectsInputRef = useRef<HTMLInputElement>(null);
  const prevProgActive = useRef<boolean>(false);
  const destinationInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSubjectsDraft(student?.status.progressaoParcial.subjects ?? '');
    setSubjectsSavedNotice(false);
    setDestinationDraft(student?.status.transferido.destination ?? '');
    setDestinationSavedNotice(false);
    setPendingTransferOpen(false);
    setTransferError('');
    setStatusConflictNotice('');
    setConfirmDelete(false);
    prevProgActive.current = student?.status.progressaoParcial.active ?? false;
  }, [
    rosterItem?.key,
    student?.id,
    student?.status.progressaoParcial.subjects,
    student?.status.transferido.destination,
  ]);

  useEffect(() => {
    const isNowActive = student?.status.progressaoParcial.active ?? false;
    if (isNowActive && !prevProgActive.current && !isCut) {
      setTimeout(() => subjectsInputRef.current?.focus(), 40);
    }
    prevProgActive.current = isNowActive;
  }, [student?.status.progressaoParcial.active, isCut]);

  useEffect(() => {
    // The 1st "Excluir" click only downloaded the backup and opened App's
    // confirmation; close this panel's own confirm box so the two steps
    // don't stack on top of each other.
    if (pendingDeleteStudentId && student?.id === pendingDeleteStudentId) {
      setConfirmDelete(false);
    }
  }, [pendingDeleteStudentId, student?.id]);

  useEffect(() => {
    if (pendingTransferOpen && !isCut) {
      setTimeout(() => destinationInputRef.current?.focus(), 40);
    }
  }, [pendingTransferOpen, isCut]);

  if (!rosterItem || !student) {
    return (
      <div className="flex h-full min-h-[460px] flex-col items-center justify-center rounded-xl border theme-surface p-10 text-center">
        <p className="text-sm font-semibold text-slate-800">Selecione um estudante</p>
        <p className="mt-1.5 max-w-xs text-xs text-slate-500 leading-relaxed">
          Clique em qualquer nome na lista ao lado para abrir a ficha completa, trocar a cor do
          nome, transferir de turma ou registrar entregas.
        </p>
      </div>
    );
  }

  const applicableDocs = getApplicableDocuments(student);
  const progress = getDocumentProgress(student);
  const afterMay = requiresBoletimAnterior(student.enrolledAt);
  const initials = getStudentInitials(student.name);
  const activeNameColor = !isCut && student.nameColor ? student.nameColor : undefined;

  const handleSaveSubjects = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isCut) return;
    const cleaned = subjectsDraft.trim();
    if (cleaned !== student.status.progressaoParcial.subjects) {
      onUpdatePartialProgressionSubjects(student.id, cleaned);
    }
    setSubjectsSavedNotice(true);
    setTimeout(() => setSubjectsSavedNotice(false), 2000);
  };

  const handleTransferToggleClick = () => {
    if (isCut) return;
    setStatusConflictNotice('');
    setTransferError('');

    if (student.status.transferido.active) {
      // Unchecking Transferido clears destination automatically in App state
      setPendingTransferOpen(false);
      setDestinationDraft('');
      onToggleStatus(student.id, 'transferido');
      return;
    }

    if (student.status.deixouDeFrequentar.active) {
      setStatusConflictNotice(
        'Não é possível marcar "Transferido" e "Deixou de Frequentar" ao mesmo tempo. Desmarque "Deixou de Frequentar" primeiro.'
      );
      return;
    }

    setPendingTransferOpen((prev) => !prev);
  };

  const handleSaveDestination = (e: React.FormEvent) => {
    e.preventDefault();
    if (isCut) return;
    const cleaned = destinationDraft.trim();
    if (!cleaned) {
      setTransferError('Informe a escola ou cidade de destino para confirmar a transferência.');
      destinationInputRef.current?.focus();
      return;
    }

    setTransferError('');
    setStatusConflictNotice('');

    if (student.status.transferido.active) {
      if (cleaned !== student.status.transferido.destination) {
        onUpdateTransferDestination(student.id, cleaned);
      }
    } else {
      onConfirmTransferStatus(student.id, cleaned);
      setPendingTransferOpen(false);
    }

    setDestinationSavedNotice(true);
    setTimeout(() => setDestinationSavedNotice(false), 2000);
  };

  const handleDeixouToggleClick = () => {
    if (isCut) return;
    setStatusConflictNotice('');
    setTransferError('');

    if (!student.status.deixouDeFrequentar.active && student.status.transferido.active) {
      setStatusConflictNotice(
        'Não é possível marcar "Deixou de Frequentar" enquanto "Transferido" estiver marcado. Desmarque "Transferido" primeiro.'
      );
      return;
    }

    setPendingTransferOpen(false);
    onToggleStatus(student.id, 'deixouDeFrequentar');
  };

  const showTransferForm = !isCut && (student.status.transferido.active || pendingTransferOpen);

  return (
    <section
      aria-label={`Ficha de ${student.name}`}
      className="flex flex-col rounded-xl border theme-surface overflow-hidden"
    >
      {/* Dossier Header */}
      <div className="px-6 py-5 border-b theme-surface-muted">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-semibold tracking-tight text-white"
              style={{
                backgroundColor: isCut ? '#94a3b8' : activeNameColor || 'var(--app-accent)',
              }}
            >
              {rosterItem.diaryNumber !== null ? (
                <span className="font-mono tabular-nums">{rosterItem.diaryNumber}</span>
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0">
              <h2
                className={`text-lg font-semibold leading-snug truncate ${
                  isCut ? 'line-through text-slate-500' : 'text-slate-900'
                }`}
                style={activeNameColor ? { color: activeNameColor } : undefined}
              >
                {rosterItem.diaryNumber !== null ? `${rosterItem.diaryNumber} - ` : ''}
                {student.name}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                  {schoolClass?.color && (
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: schoolClass.color }}
                    />
                  )}
                  {isCut ? 'Turma (registro cortado):' : 'Turma atual:'}{' '}
                  {schoolClass ? `${schoolClass.name} (${schoolClass.shift})` : 'Sem turma'}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-mono tabular-nums">Ano {student.schoolYear}</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>
                  Matrícula{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {formatDateBR(student.enrolledAt)}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 no-print">
            {!isCut &&
              (!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  aria-label={`Excluir aluno ${student.name}`}
                  title="Excluir aluno"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 max-w-[260px]">
                  <span className="text-[11px] font-medium text-red-900 truncate max-w-[140px]">
                    Excluir {student.name}?
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteStudent(student.id)}
                    className="text-xs font-semibold text-red-700 hover:text-red-900 cursor-pointer whitespace-nowrap"
                  >
                    Confirmar
                  </button>
                  <span aria-hidden="true" className="text-red-300">
                    /
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Não
                  </button>
                </div>
              ))}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                aria-label="Fechar ficha"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Action row: Transfer class + Edit + Quick student name color (locked on cut rows) */}
        {!isCut && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenTransferClass(student)}
                disabled={!canTransferClass}
                className="inline-flex items-center gap-1.5 rounded-lg theme-accent-btn px-3 py-1.5 text-xs font-medium disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                title={
                  canTransferClass
                    ? 'Transferir este aluno para outra turma do mesmo ano'
                    : 'Crie ao menos 2 turmas neste ano para transferir'
                }
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Transferir de turma</span>
              </button>

              <button
                type="button"
                onClick={() => onEditStudent(student)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                title="Editar nome ou data de matrícula"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Editar cadastro</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5" aria-label="Cor do nome do aluno">
              <span className="text-[11px] text-slate-500 mr-0.5">Cor:</span>
              {ENTITY_COLOR_SWATCHES.map((sw) => {
                const isSelected = (student.nameColor || '') === sw.hex;
                return (
                  <button
                    key={sw.label}
                    type="button"
                    onClick={() => onChangeStudentColor(student.id, sw.hex)}
                    title={`Cor do nome: ${sw.label}`}
                    aria-label={`Cor do nome: ${sw.label}`}
                    className={`h-5 w-5 rounded-full border flex items-center justify-center cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-offset-1 ring-slate-700 scale-105'
                        : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: sw.hex || '#e2e8f0' }}
                  >
                    {!sw.hex && <span className="text-[9px] font-bold text-slate-600">A</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Cut / Included transfer notice */}
        {isCut && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-700" />
            <div>
              <strong>Cortado desta turma em {formatDateBR(rosterItem.cutAt)}</strong>
              {rosterItem.movedToClassName
                ? ` — transferido para ${rosterItem.movedToClassName}.`
                : '.'}{' '}
              Registro somente leitura nesta turma. Para alterar documentos, ocorrências ou
              cadastro, abra o aluno na turma atual.
            </div>
          </div>
        )}

        {!isCut && rosterItem.transferredFromClassName && (
          <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
            <strong>Incluído nesta turma em {formatDateBR(rosterItem.joinedAt)}</strong> — veio de{' '}
            {rosterItem.transferredFromClassName}.
          </div>
        )}

        {/* Required documentation progress */}
        <div className="mt-4 pt-3.5 border-t border-slate-200">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-slate-600">
              Documentação obrigatória
              {afterMay ? ' · Boletim escolar obrigatório (Maio+)' : ' · Foto é opcional'}
            </span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                progress.isComplete ? 'text-emerald-700' : 'text-slate-800'
              }`}
            >
              {progress.delivered} de {progress.total} ({progress.percent}%)
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${progress.percent}%`,
                backgroundColor: progress.isComplete ? '#16a34a' : 'var(--app-accent)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Documentação */}
      <div className="px-6 py-5 border-b border-slate-200">
        <div className="mb-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Checklist de documentos</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {isCut
              ? 'Visualização somente leitura do registro cortado.'
              : 'Clique para registrar entrega com dia e hora. A Foto 3x4 é opcional e não gera pendência.'}
          </p>
        </div>

        <div className="space-y-2">
          {applicableDocs.map((doc) => {
            const record = student.documents[doc.key];
            const isDelivered = record?.delivered ?? false;
            const isBoletim = doc.afterMayOnly === true;
            const isOptional = doc.optional === true;

            return (
              <button
                key={doc.key}
                type="button"
                role="checkbox"
                aria-checked={isDelivered}
                disabled={isCut}
                onClick={() => !isCut && onToggleDocument(student.id, doc.key)}
                className={`w-full min-h-[50px] flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left ${
                  isCut ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  isDelivered
                    ? 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50'
                    : isBoletim
                      ? 'border-amber-300 bg-amber-50/60 hover:bg-amber-50'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border ${
                      isDelivered
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : isBoletim
                          ? 'border-amber-500 bg-white'
                          : 'border-slate-300 bg-white'
                    }`}
                  >
                    {isDelivered && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 leading-tight">
                      {doc.label}
                      {isOptional && (
                        <span className="ml-1.5 text-xs font-normal text-slate-500">
                          (Opcional)
                        </span>
                      )}
                    </div>
                    {isBoletim && (
                      <div className="mt-0.5 text-xs text-amber-800">
                        Documento obrigatório · Matrícula a partir de maio
                      </div>
                    )}
                    {isOptional && !isDelivered && (
                      <div className="mt-0.5 text-xs text-slate-500">
                        Não gera pendência se permanecer desmarcado
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {isDelivered ? (
                    <div>
                      <div className="text-xs font-semibold text-emerald-800">Entregue</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-600">
                        {formatDateTimeBR(record.deliveredAt)}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-slate-400">
                      {isOptional ? 'Opcional' : 'Pendente'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Situação e Ocorrências */}
      <div className="px-6 py-5 border-b border-slate-200">
        <div className="mb-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Situação e ocorrências</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {isCut
              ? 'Visualização somente leitura do registro cortado.'
              : 'Cada marcação registra automaticamente a data e o horário da alteração.'}
          </p>
        </div>

        {statusConflictNotice && (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
          >
            {statusConflictNotice}
          </div>
        )}

        <div className="space-y-2.5">
          {/* Aluno que Necessita de Suporte Pedagógico */}
          <button
            type="button"
            role="checkbox"
            aria-checked={student.status.suportePedagogico.active}
            disabled={isCut}
            onClick={() => !isCut && onToggleStatus(student.id, 'suportePedagogico')}
            className={`w-full min-h-[50px] flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left ${
              isCut ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
            } ${
              student.status.suportePedagogico.active
                ? 'border-blue-200 bg-blue-50/50 hover:bg-blue-50'
                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border ${
                  student.status.suportePedagogico.active
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-300 bg-white'
                }`}
              >
                {student.status.suportePedagogico.active && (
                  <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                )}
              </span>
              <div>
                <div className="text-sm font-medium text-slate-900">
                  Aluno que Necessita de Suporte Pedagógico
                </div>
                <div className="text-xs text-slate-500">
                  Aluno que necessita de suporte pedagógico
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              {student.status.suportePedagogico.active ? (
                <div>
                  <div className="text-xs font-semibold text-blue-800">Registrado</div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-600">
                    {formatDateTimeBR(student.status.suportePedagogico.recordedAt)}
                  </div>
                </div>
              ) : (
                <span className="text-xs text-slate-400">Não marcado</span>
              )}
            </div>
          </button>

          {/* Progressão Parcial + Disciplinas */}
          <div
            className={`rounded-lg border ${
              student.status.progressaoParcial.active
                ? 'border-violet-300 bg-violet-50/45'
                : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              role="checkbox"
              aria-checked={student.status.progressaoParcial.active}
              disabled={isCut}
              onClick={() => !isCut && onToggleStatus(student.id, 'progressaoParcial')}
              className={`w-full min-h-[50px] flex items-center justify-between gap-3 px-4 py-2.5 text-left rounded-lg ${
                isCut
                  ? 'opacity-65 cursor-not-allowed'
                  : 'hover:bg-slate-900/[0.02] cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border ${
                    student.status.progressaoParcial.active
                      ? 'border-violet-700 bg-violet-700 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {student.status.progressaoParcial.active && (
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  )}
                </span>
                <div>
                  <div className="text-sm font-medium text-slate-900">Progressão Parcial</div>
                  <div className="text-xs text-slate-500">
                    Permite informar a(s) disciplina(s) em progressão parcial
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                {student.status.progressaoParcial.active ? (
                  <div>
                    <div className="text-xs font-semibold text-violet-800">Registrado</div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-600">
                      {formatDateTimeBR(student.status.progressaoParcial.recordedAt)}
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Não marcado</span>
                )}
              </div>
            </button>

            {student.status.progressaoParcial.active &&
              (isCut ? (
                <div className="border-t border-violet-200 px-4 py-2.5 bg-white/80 rounded-b-lg text-xs text-slate-600">
                  Disciplina(s):{' '}
                  <strong className="text-slate-800">
                    {student.status.progressaoParcial.subjects || 'Não informada'}
                  </strong>
                </div>
              ) : (
                <form
                  onSubmit={handleSaveSubjects}
                  className="border-t border-violet-200 px-4 py-3.5 bg-white rounded-b-lg"
                >
                  <label
                    htmlFor={`prog-subjects-${student.id}`}
                    className="block text-xs font-medium text-slate-700"
                  >
                    Disciplina(s) em Progressão Parcial
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      ref={subjectsInputRef}
                      id={`prog-subjects-${student.id}`}
                      type="text"
                      value={subjectsDraft}
                      onChange={(e) => setSubjectsDraft(e.target.value)}
                      onBlur={() => handleSaveSubjects()}
                      placeholder="Ex.: Matemática, Língua Portuguesa"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-700 focus:outline-none focus:ring-2 focus:ring-violet-700/15"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-violet-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Salvar disciplinas
                    </button>
                  </div>
                  {subjectsSavedNotice && (
                    <p className="mt-1.5 text-xs font-medium text-emerald-700">
                      Disciplina(s) da progressão parcial salvas.
                    </p>
                  )}
                </form>
              ))}
          </div>

          {/* Transferido de escola + Destino obrigatório */}
          <div
            className={`rounded-lg border ${
              student.status.transferido.active || pendingTransferOpen
                ? 'border-amber-300 bg-amber-50/45'
                : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              role="checkbox"
              aria-checked={student.status.transferido.active}
              disabled={isCut}
              onClick={handleTransferToggleClick}
              className={`w-full min-h-[50px] flex items-center justify-between gap-3 px-4 py-2.5 text-left rounded-lg ${
                isCut
                  ? 'opacity-65 cursor-not-allowed'
                  : 'hover:bg-slate-900/[0.02] cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border ${
                    student.status.transferido.active
                      ? 'border-amber-700 bg-amber-700 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {student.status.transferido.active && (
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  )}
                </span>
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    Transferido (outra escola)
                  </div>
                  <div className="text-xs text-slate-500">
                    Exige informar a escola ou cidade de destino para confirmar
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                {student.status.transferido.active ? (
                  <div>
                    <div className="text-xs font-semibold text-amber-800">Registrado</div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-600">
                      {formatDateTimeBR(student.status.transferido.recordedAt)}
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">
                    {pendingTransferOpen ? 'Informe o destino' : 'Não marcado'}
                  </span>
                )}
              </div>
            </button>

            {isCut && student.status.transferido.active && (
              <div className="border-t border-amber-200 px-4 py-2.5 bg-white/80 rounded-b-lg text-xs text-slate-600">
                Destino:{' '}
                <strong className="text-slate-800">
                  {student.status.transferido.destination || 'Não informado'}
                </strong>
              </div>
            )}

            {showTransferForm && (
              <form
                onSubmit={handleSaveDestination}
                className="border-t border-amber-200 px-4 py-3.5 bg-white rounded-b-lg"
              >
                <label
                  htmlFor={`transfer-dest-${student.id}`}
                  className="block text-xs font-medium text-slate-700"
                >
                  Para onde o estudante foi? (Escola / Cidade) *
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    ref={destinationInputRef}
                    id={`transfer-dest-${student.id}`}
                    type="text"
                    value={destinationDraft}
                    onChange={(e) => {
                      setDestinationDraft(e.target.value);
                      if (transferError) setTransferError('');
                    }}
                    placeholder="Ex.: E.E. Machado de Assis — Campinas/SP"
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {student.status.transferido.active ? 'Salvar destino' : 'Confirmar transferência'}
                  </button>
                  {pendingTransferOpen && !student.status.transferido.active && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingTransferOpen(false);
                        setDestinationDraft('');
                        setTransferError('');
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
                {transferError && (
                  <p className="mt-1.5 text-xs font-medium text-red-700">{transferError}</p>
                )}
                {destinationSavedNotice && (
                  <p className="mt-1.5 text-xs font-medium text-emerald-700">
                    Destino da transferência salvo.
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Deixou de Frequentar */}
          <button
            type="button"
            role="checkbox"
            aria-checked={student.status.deixouDeFrequentar.active}
            disabled={isCut}
            onClick={handleDeixouToggleClick}
            className={`w-full min-h-[50px] flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left ${
              isCut ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
            } ${
              student.status.deixouDeFrequentar.active
                ? 'border-red-200 bg-red-50/50 hover:bg-red-50'
                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border ${
                  student.status.deixouDeFrequentar.active
                    ? 'border-red-700 bg-red-700 text-white'
                    : 'border-slate-300 bg-white'
                }`}
              >
                {student.status.deixouDeFrequentar.active && (
                  <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                )}
              </span>
              <div>
                <div className="text-sm font-medium text-slate-900">Deixou de Frequentar</div>
                <div className="text-xs text-slate-500">
                  Registro de abandono ou ausência contínua
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              {student.status.deixouDeFrequentar.active ? (
                <div>
                  <div className="text-xs font-semibold text-red-800">Registrado</div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-600">
                    {formatDateTimeBR(student.status.deixouDeFrequentar.recordedAt)}
                  </div>
                </div>
              ) : (
                <span className="text-xs text-slate-400">Não marcado</span>
              )}
            </div>
          </button>
        </div>
      </div>

      {/* Histórico */}
      <div className="px-6 py-4 theme-surface-muted">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Histórico de movimentações</span>
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {student.history.length} {student.history.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {student.history.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma movimentação registrada ainda.</p>
        ) : (
          <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {student.history.slice(0, 15).map((entry) => (
              <li
                key={entry.id}
                className="flex items-baseline justify-between gap-3 text-xs py-1.5 border-b border-slate-200 last:border-b-0"
              >
                <span className="text-slate-700 leading-snug">{entry.action}</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                  {formatDateTimeBR(entry.timestamp)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export const StudentDetailPanel = React.memo(StudentDetailPanelComponent);

