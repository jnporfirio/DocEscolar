
import React, { useState } from 'react';
import { BookOpen, Check, MapPin, X } from 'lucide-react';
import { DocumentKey, RosterItem, SchoolClass, StatusKey, Student } from '../types/school';
import {
  ALL_DOCUMENTS,
  formatDateBR,
  formatShortDateTimeBR,
  requiresBoletimAnterior,
} from '../utils/schoolRules';

interface SpreadsheetViewProps {
  rosterItems: RosterItem[];
  classMap: Map<string, SchoolClass>;
  showClassColumn: boolean;
  onToggleDocument: (studentId: string, docKey: DocumentKey) => void;
  onToggleStatus: (studentId: string, statusKey: StatusKey) => void;
  onConfirmTransferStatus: (studentId: string, destination: string) => void;
  onUpdatePartialProgressionSubjects: (studentId: string, subjects: string) => void;
  onUpdateTransferDestination: (studentId: string, destination: string) => void;
  onSelectRosterItem: (rosterKey: string) => void;
}

const SpreadsheetViewComponent: React.FC<SpreadsheetViewProps> = ({
  rosterItems,
  classMap,
  showClassColumn,
  onToggleDocument,
  onToggleStatus,
  onConfirmTransferStatus,
  onUpdatePartialProgressionSubjects,
  onUpdateTransferDestination,
  onSelectRosterItem,
}) => {
  const [progModalStudent, setProgModalStudent] = useState<Student | null>(null);
  const [subjectsInput, setSubjectsInput] = useState('');
  const [transferModalStudent, setTransferModalStudent] = useState<Student | null>(null);
  const [destinationInput, setDestinationInput] = useState('');
  const [transferModalError, setTransferModalError] = useState('');
  const [statusConflictNotice, setStatusConflictNotice] = useState<string | null>(null);

  const handleProgClick = (item: RosterItem) => {
    if (item.isCut) return;
    const student = item.student;
    const wasActive = student.status.progressaoParcial.active;
    onToggleStatus(student.id, 'progressaoParcial');
    if (!wasActive) {
      setSubjectsInput(student.status.progressaoParcial.subjects || '');
      setProgModalStudent(student);
    }
  };

  const openSubjectsEditor = (item: RosterItem) => {
    if (item.isCut) return;
    setSubjectsInput(item.student.status.progressaoParcial.subjects || '');
    setProgModalStudent(item.student);
  };

  const handleSaveSubjects = (e: React.FormEvent) => {
    e.preventDefault();
    if (!progModalStudent) return;
    onUpdatePartialProgressionSubjects(progModalStudent.id, subjectsInput.trim());
    setProgModalStudent(null);
  };

  const handleTransferClick = (item: RosterItem) => {
    if (item.isCut) return;
    setStatusConflictNotice(null);
    const student = item.student;
    if (student.status.transferido.active) {
      // Unchecking clears destination automatically
      onToggleStatus(student.id, 'transferido');
      return;
    }
    if (student.status.deixouDeFrequentar.active) {
      setStatusConflictNotice(
        `Não é possível marcar "Transferido" e "Deixou de Frequentar" ao mesmo tempo para ${student.name}. Desmarque "Deixou de Frequentar" primeiro.`
      );
      return;
    }
    // Require non-empty destination before activating Transferido
    setDestinationInput(student.status.transferido.destination || '');
    setTransferModalError('');
    setTransferModalStudent(student);
  };

  const openDestinationEditor = (item: RosterItem) => {
    if (item.isCut) return;
    setDestinationInput(item.student.status.transferido.destination || '');
    setTransferModalError('');
    setTransferModalStudent(item.student);
  };

  const handleSaveDestination = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferModalStudent) return;
    const cleaned = destinationInput.trim();
    if (!cleaned) {
      setTransferModalError('Informe a escola ou cidade de destino para salvar.');
      return;
    }
    if (transferModalStudent.status.transferido.active) {
      onUpdateTransferDestination(transferModalStudent.id, cleaned);
    } else {
      onConfirmTransferStatus(transferModalStudent.id, cleaned);
    }
    setTransferModalError('');
    setTransferModalStudent(null);
  };

  const handleDeixouClick = (item: RosterItem) => {
    if (item.isCut) return;
    setStatusConflictNotice(null);
    const student = item.student;
    if (!student.status.deixouDeFrequentar.active && student.status.transferido.active) {
      setStatusConflictNotice(
        `Não é possível marcar "Deixou de Frequentar" enquanto "Transferido" estiver ativo para ${student.name}. Desmarque "Transferido" primeiro.`
      );
      return;
    }
    onToggleStatus(student.id, 'deixouDeFrequentar');
  };

  return (
    <>
      {statusConflictNotice && (
        <div
          role="alert"
          className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800"
        >
          <span>{statusConflictNotice}</span>
          <button
            type="button"
            onClick={() => setStatusConflictNotice(null)}
            className="rounded p-1 text-red-600 hover:bg-red-100 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="rounded-xl border theme-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 theme-surface-muted text-xs font-semibold text-slate-700">
                <th className="px-3 py-3.5 text-center whitespace-nowrap border-r border-slate-200 w-14">
                  Nº
                </th>
                <th className="sticky left-0 z-10 theme-surface-muted px-4 py-3.5 min-w-[230px] border-r border-slate-200">
                  Aluno
                </th>
                {showClassColumn && (
                  <th className="px-3 py-3.5 whitespace-nowrap border-r border-slate-200">Turma</th>
                )}
                <th className="px-3 py-3.5 whitespace-nowrap border-r border-slate-200">
                  Matrícula
                </th>
                {ALL_DOCUMENTS.map((doc) => (
                  <th
                    key={doc.key}
                    className={`px-2.5 py-3.5 text-center whitespace-nowrap border-r border-slate-200 ${
                      doc.afterMayOnly ? 'bg-amber-50 text-amber-900' : ''
                    }`}
                    title={
                      doc.afterMayOnly
                        ? 'Obrigatório para alunos matriculados a partir de maio'
                        : doc.optional
                          ? 'Documento opcional — não gera pendência'
                          : doc.label
                    }
                  >
                    {doc.shortLabel}
                  </th>
                ))}
                <th className="px-2.5 py-3.5 text-center whitespace-nowrap border-r border-slate-200">
                  Suporte Pedagógico
                </th>
                <th className="px-2.5 py-3.5 text-center whitespace-nowrap border-r border-slate-200 min-w-[155px]">
                  Progressão Parcial
                </th>
                <th className="px-2.5 py-3.5 text-center whitespace-nowrap border-r border-slate-200 min-w-[148px]">
                  Transferido
                </th>
                <th className="px-2.5 py-3.5 text-center whitespace-nowrap">Deixou freq.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {rosterItems.map((item) => {
                const student = item.student;
                const cls = classMap.get(item.classId);
                const afterMay = requiresBoletimAnterior(student.enrolledAt);
                const nameColor = !item.isCut && student.nameColor ? student.nameColor : undefined;
                const cutTitle = item.isCut
                  ? 'Registro cortado (somente leitura) — abra o aluno na turma atual para editar'
                  : undefined;

                return (
                  <tr
                    key={item.key}
                    className={`group ${
                      item.isCut ? 'bg-slate-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-3 py-2.5 text-center font-mono tabular-nums font-semibold text-slate-600 border-r border-slate-200">
                      {item.diaryNumber !== null ? item.diaryNumber : '—'}
                    </td>

                    <td
                      className={`sticky left-0 z-10 px-4 py-2.5 border-r border-slate-200 ${
                        item.isCut ? 'bg-slate-50' : 'bg-white group-hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectRosterItem(item.key)}
                        className={`text-left font-medium cursor-pointer block ${
                          item.isCut
                            ? 'line-through text-slate-500 hover:text-slate-700'
                            : 'text-slate-900 hover:underline'
                        }`}
                        style={nameColor ? { color: nameColor } : undefined}
                      >
                        {student.name}
                      </button>
                      {item.isCut && (
                        <div className="mt-0.5 text-[11px] text-red-700">
                          Cortado da turma em {formatDateBR(item.cutAt)}
                          {item.movedToClassName ? ` → ${item.movedToClassName}` : ''} (somente
                          leitura)
                        </div>
                      )}
                      {!item.isCut && item.transferredFromClassName && (
                        <div className="mt-0.5 text-[11px] text-blue-700">
                          Incluído em {formatDateBR(item.joinedAt)} (veio de{' '}
                          {item.transferredFromClassName})
                        </div>
                      )}
                    </td>

                    {showClassColumn && (
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600 border-r border-slate-200">
                        <span className="inline-flex items-center gap-1.5">
                          {cls?.color && (
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cls.color }}
                            />
                          )}
                          <span>{cls?.name ?? '—'}</span>
                        </span>
                      </td>
                    )}

                    <td className="px-3 py-2.5 whitespace-nowrap font-mono tabular-nums text-slate-700 border-r border-slate-200">
                      {formatDateBR(student.enrolledAt)}
                    </td>

                    {ALL_DOCUMENTS.map((doc) => {
                      if (doc.afterMayOnly && !afterMay) {
                        return (
                          <td
                            key={doc.key}
                            className="px-2 py-2 text-center text-[11px] text-slate-400 border-r border-slate-200 bg-slate-50/50"
                          >
                            —
                          </td>
                        );
                      }

                      const rec = student.documents[doc.key];
                      const delivered = rec?.delivered ?? false;

                      return (
                        <td
                          key={doc.key}
                          className={`px-2 py-2 text-center border-r border-slate-200 ${
                            doc.afterMayOnly ? 'bg-amber-50/40' : ''
                          }`}
                        >
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={delivered}
                            aria-label={`${doc.label} de ${student.name}`}
                            disabled={item.isCut}
                            title={cutTitle}
                            onClick={() => !item.isCut && onToggleDocument(student.id, doc.key)}
                            className={`mx-auto flex flex-col items-center justify-center gap-0.5 rounded-md p-1.5 min-w-[66px] ${
                              item.isCut
                                ? 'opacity-55 cursor-not-allowed'
                                : 'hover:bg-slate-100 cursor-pointer'
                            }`}
                          >
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-[5px] border ${
                                delivered
                                  ? 'border-emerald-700 bg-emerald-700 text-white'
                                  : doc.afterMayOnly
                                    ? 'border-amber-500 bg-white'
                                    : 'border-slate-300 bg-white'
                              }`}
                            >
                              {delivered && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
                            </span>
                            {delivered && rec.deliveredAt && (
                              <span className="font-mono tabular-nums text-[10px] text-slate-500 whitespace-nowrap">
                                {formatShortDateTimeBR(rec.deliveredAt)}
                              </span>
                            )}
                          </button>
                        </td>
                      );
                    })}

                    {/* Aluno que Necessita de Suporte Pedagógico */}
                    <td className="px-2 py-2 text-center border-r border-slate-200">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={student.status.suportePedagogico.active}
                        aria-label={`Aluno que necessita de suporte pedagógico: ${student.name}`}
                        disabled={item.isCut}
                        title={cutTitle}
                        onClick={() => !item.isCut && onToggleStatus(student.id, 'suportePedagogico')}
                        className={`mx-auto flex flex-col items-center justify-center gap-0.5 rounded-md p-1.5 min-w-[66px] ${
                          item.isCut
                            ? 'opacity-55 cursor-not-allowed'
                            : 'hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-[5px] border ${
                            student.status.suportePedagogico.active
                              ? 'border-blue-700 bg-blue-700 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {student.status.suportePedagogico.active && (
                            <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                          )}
                        </span>
                        {student.status.suportePedagogico.active &&
                          student.status.suportePedagogico.recordedAt && (
                            <span className="font-mono tabular-nums text-[10px] text-slate-500 whitespace-nowrap">
                              {formatShortDateTimeBR(student.status.suportePedagogico.recordedAt)}
                            </span>
                          )}
                      </button>
                    </td>

                    {/* Progressão Parcial */}
                    <td className="px-2 py-2 text-center border-r border-slate-200">
                      <div className="flex flex-col items-center gap-1">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={student.status.progressaoParcial.active}
                          aria-label={`Progressão Parcial de ${student.name}`}
                          disabled={item.isCut}
                          title={cutTitle}
                          onClick={() => handleProgClick(item)}
                          className={`flex flex-col items-center justify-center gap-0.5 rounded-md p-1.5 min-w-[66px] ${
                            item.isCut
                              ? 'opacity-55 cursor-not-allowed'
                              : 'hover:bg-slate-100 cursor-pointer'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-[5px] border ${
                              student.status.progressaoParcial.active
                                ? 'border-violet-700 bg-violet-700 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {student.status.progressaoParcial.active && (
                              <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                            )}
                          </span>
                          {student.status.progressaoParcial.active &&
                            student.status.progressaoParcial.recordedAt && (
                              <span className="font-mono tabular-nums text-[10px] text-slate-500 whitespace-nowrap">
                                {formatShortDateTimeBR(student.status.progressaoParcial.recordedAt)}
                              </span>
                            )}
                        </button>
                        {student.status.progressaoParcial.active && (
                          <button
                            type="button"
                            disabled={item.isCut}
                            onClick={() => openSubjectsEditor(item)}
                            className={`inline-flex items-center gap-1 text-[11px] text-violet-800 max-w-[145px] truncate ${
                              item.isCut ? 'opacity-60 cursor-not-allowed' : 'hover:underline cursor-pointer'
                            }`}
                            title={
                              cutTitle ||
                              student.status.progressaoParcial.subjects ||
                              'Clique para informar a(s) disciplina(s)'
                            }
                          >
                            <BookOpen className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {student.status.progressaoParcial.subjects || 'Informar disciplina(s)'}
                            </span>
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Transferido */}
                    <td className="px-2 py-2 text-center border-r border-slate-200">
                      <div className="flex flex-col items-center gap-1">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={student.status.transferido.active}
                          aria-label={`Transferido de ${student.name}`}
                          disabled={item.isCut}
                          title={cutTitle}
                          onClick={() => handleTransferClick(item)}
                          className={`flex flex-col items-center justify-center gap-0.5 rounded-md p-1.5 min-w-[66px] ${
                            item.isCut
                              ? 'opacity-55 cursor-not-allowed'
                              : 'hover:bg-slate-100 cursor-pointer'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-[5px] border ${
                              student.status.transferido.active
                                ? 'border-amber-700 bg-amber-700 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {student.status.transferido.active && (
                              <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                            )}
                          </span>
                          {student.status.transferido.active &&
                            student.status.transferido.recordedAt && (
                              <span className="font-mono tabular-nums text-[10px] text-slate-500 whitespace-nowrap">
                                {formatShortDateTimeBR(student.status.transferido.recordedAt)}
                              </span>
                            )}
                        </button>
                        {student.status.transferido.active && (
                          <button
                            type="button"
                            disabled={item.isCut}
                            onClick={() => openDestinationEditor(item)}
                            className={`inline-flex items-center gap-1 text-[11px] text-amber-800 max-w-[140px] truncate ${
                              item.isCut ? 'opacity-60 cursor-not-allowed' : 'hover:underline cursor-pointer'
                            }`}
                            title={
                              cutTitle ||
                              student.status.transferido.destination ||
                              'Clique para informar o destino'
                            }
                          >
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {student.status.transferido.destination || 'Informar destino'}
                            </span>
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Deixou de Frequentar */}
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={student.status.deixouDeFrequentar.active}
                        aria-label={`Deixou de frequentar de ${student.name}`}
                        disabled={item.isCut}
                        title={cutTitle}
                        onClick={() => handleDeixouClick(item)}
                        className={`mx-auto flex flex-col items-center justify-center gap-0.5 rounded-md p-1.5 min-w-[66px] ${
                          item.isCut
                            ? 'opacity-55 cursor-not-allowed'
                            : 'hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-[5px] border ${
                            student.status.deixouDeFrequentar.active
                              ? 'border-red-700 bg-red-700 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {student.status.deixouDeFrequentar.active && (
                            <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                          )}
                        </span>
                        {student.status.deixouDeFrequentar.active &&
                          student.status.deixouDeFrequentar.recordedAt && (
                            <span className="font-mono tabular-nums text-[10px] text-slate-500 whitespace-nowrap">
                              {formatShortDateTimeBR(student.status.deixouDeFrequentar.recordedAt)}
                            </span>
                          )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inline modal for entering Progressão Parcial subjects directly from Spreadsheet mode */}
      {progModalStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="prog-subjects-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border theme-surface p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="prog-subjects-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Disciplina(s) em Progressão Parcial
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{progModalStudent.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setProgModalStudent(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubjects} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="spreadsheet-prog-subjects"
                  className="block text-xs font-medium text-slate-700"
                >
                  Em qual(is) disciplina(s) o aluno está em progressão parcial?
                </label>
                <input
                  id="spreadsheet-prog-subjects"
                  type="text"
                  autoFocus
                  value={subjectsInput}
                  onChange={(e) => setSubjectsInput(e.target.value)}
                  placeholder="Ex.: Matemática, Língua Portuguesa"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-violet-700 focus:outline-none focus:ring-2 focus:ring-violet-700/15"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setProgModalStudent(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-violet-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-800 cursor-pointer"
                >
                  Salvar disciplinas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline modal for entering required Transfer destination directly from Spreadsheet mode */}
      {transferModalStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-dest-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border theme-surface p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="transfer-dest-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Destino da transferência (escola)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{transferModalStudent.name}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTransferModalStudent(null);
                  setTransferModalError('');
                }}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDestination} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="spreadsheet-transfer-dest"
                  className="block text-xs font-medium text-slate-700"
                >
                  Para onde o estudante foi? (Escola / Cidade) *
                </label>
                <input
                  id="spreadsheet-transfer-dest"
                  type="text"
                  autoFocus
                  value={destinationInput}
                  onChange={(e) => {
                    setDestinationInput(e.target.value);
                    if (transferModalError) setTransferModalError('');
                  }}
                  placeholder="Ex.: E.E. Prof. José de Alencar — Sorocaba/SP"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
                {transferModalError && (
                  <p className="mt-1.5 text-xs font-medium text-red-700">{transferModalError}</p>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setTransferModalStudent(null);
                    setTransferModalError('');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg theme-accent-btn px-3.5 py-2 text-xs font-medium cursor-pointer"
                >
                  {transferModalStudent.status.transferido.active
                    ? 'Salvar destino'
                    : 'Confirmar transferência'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export const SpreadsheetView = React.memo(SpreadsheetViewComponent);

