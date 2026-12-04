
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FolderOpen,
  LayoutList,
  Menu,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AppAppearance,
  DocumentKey,
  FilterMode,
  MAX_STUDENTS_PER_YEAR,
  RosterItem,
  SCHOOL_YEARS,
  SchoolClass,
  SchoolDatabase,
  SchoolYear,
  SortMode,
  StatusKey,
  Student,
  WorkspaceView,
} from './types/school';
import { EMPTY_SCHOOL_DATA, type InvalidYearInfo } from './data/initialData';
import {
  SaveDatabaseOptions,
  clearAllLocalData,
  confirmInvalidYearLoad,
  loadDatabaseAsync,
  saveDatabaseAsync,
  writeSyncMirror,
} from './data/storage';
import { saveFile } from './utils/downloadFile';
import {
  ALL_DOCUMENTS,
  STATUS_LABELS,
  assignMissingDiaryNumbers,
  buildActiveDiaryNumberMap,
  buildClassRoster,
  compareStudentNames,
  createEmptyDocuments,
  createId,
  formatDateBR,
  formatTimeHM,
  getDocumentProgress,
  getStudentInitials,
  normalizeEntityKey,
  requiresBoletimAnterior,
  sanitizeStudentName,
  validateTransferDate,
} from './utils/schoolRules';
import { StudentDetailPanel } from './components/StudentDetailPanel';
import { SpreadsheetView } from './components/SpreadsheetView';
import {
  AppearanceModal,
  ClassModal,
  ExportModal,
  StudentModal,
  TransferClassModal,
} from './components/Modals';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { APP_VERSION_LABEL } from './utils/appInfo';
import { exportAutoBackupJSON, exportEmergencyBackupJSON } from './utils/exportData';
import {
  DEFAULT_APPEARANCE,
  applyAppearanceToDocument,
  normalizeAppearance,
} from './utils/themes';

const FILTER_OPTIONS: Array<{ key: FilterMode; label: string }> = [
  { key: 'all', label: 'Todos' },
  { key: 'pending', label: 'Pendentes' },
  { key: 'complete', label: 'Completos' },
  { key: 'afterMay', label: 'Maio+ (Boletim)' },
  { key: 'suportePedagogico', label: 'Suporte Pedagógico' },
  { key: 'progressaoParcial', label: 'Prog. Parcial' },
  { key: 'transferido', label: 'Transferidos' },
  { key: 'deixouDeFrequentar', label: 'Deixou freq.' },
];

export default function App() {
  const [db, setDb] = useState<SchoolDatabase>(EMPTY_SCHOOL_DATA);
  const [dbReady, setDbReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [systemWarnings, setSystemWarnings] = useState<string[]>([]);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [selectedYear, setSelectedYear] = useState<SchoolYear>(2027);
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedRosterKey, setSelectedRosterKey] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('nameAsc');
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>('ledger');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modals
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [transferStudent, setTransferStudent] = useState<Student | null>(null);
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [appearanceModalOpen, setAppearanceModalOpen] = useState(false);
  const [deletingClassId, setDeletingClassId] = useState<string | null>(null);

  // Two-step delete: the 1st click only downloads the safety backup and opens
  // the confirmation below; nothing is deleted until "Confirmar exclusão".
  interface PendingDelete {
    kind: 'class' | 'student';
    id: string;
    label: string;
    detail: string;
    backupFile: string;
  }
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

  // Invalid school year found while loading the local database. The raw data
  // is kept untouched until the user explicitly confirms the remap to 2027.
  const [pendingInvalidYear, setPendingInvalidYear] = useState<{
    info: InvalidYearInfo;
    raw: Partial<SchoolDatabase>;
  } | null>(null);
  const [invalidYearCancelled, setInvalidYearCancelled] = useState(false);

  const latestDbRef = useRef(db);
  latestDbRef.current = db;
  const dbReadyRef = useRef(dbReady);
  dbReadyRef.current = dbReady;
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingSaveOptionsRef = useRef<SaveDatabaseOptions | undefined>(undefined);

  const currentAppearance = useMemo(
    () => normalizeAppearance(db.appearance ?? DEFAULT_APPEARANCE),
    [db.appearance]
  );

  useEffect(() => {
    applyAppearanceToDocument(currentAppearance);
  }, [currentAppearance]);

  // Pergunta de salvar ao fechar o aplicativo + apagar os dados ao fechar
  // (Bugs 4, 5 e 8 — um único fluxo de fechar).
  //
  // POR QUE A VERSÃO 1.4.0 NÃO FECHAVA: o código antigo chamava
  // event.preventDefault() na hora e, depois, tentava fechar com
  // win.close() — e esse segundo fechar não acontecia (ficava em silêncio,
  // sem erro na tela). O jeito certo, como o próprio Tauri ensina, é
  // decidir DENTRO do pedido de fechar: a pergunta é feita primeiro e
  // SÓ se a resposta for "Cancelar" é que se impede o fechamento. Se for
  // "Sim" ou "Não", o trabalho é feito (salvar e/ou apagar os dados) e o
  // fechamento original continua sozinho, sem chamar close() de novo.
  //
  // Fluxo: ao mandar fechar o .exe, aparece "Ao fechar, todos os dados
  // serão apagados deste computador. Recomendo salvar, você quer salvar?"
  // - "Sim, salvar e fechar": abre a janelinha do Windows para escolher
  //   onde salvar o backup completo (.json); se cancelar a janelinha, o
  //   fechamento é cancelado (volta ao aplicativo, sem apagar nada).
  // - "Não, fechar sem salvar": apaga todos os dados e fecha.
  // - "Cancelar": volta ao aplicativo, sem apagar nada e sem fechar.
  // No navegador, o beforeunload é um reforço (o navegador mostra a
  // pergunta dele). Os dados só são apagados DEPOIS da escolha, nunca
  // antes — e o salvamento automático é parado antes de apagar, para
  // nenhuma gravação pendente trazer os dados de volta depois.
  const [closeSavePromptOpen, setCloseSavePromptOpen] = useState(false);
  const [closeNotice, setCloseNotice] = useState<string | null>(null);
  const closeDecisionRef = useRef<{
    resolve: (choice: 'yes' | 'no' | 'cancel') => void;
  } | null>(null);
  const closeHandledRef = useRef(false);

  // Espera a gravação pendente terminar e apaga TODOS os dados locais
  // (IndexedDB + espelho do localStorage + caches). Também aponta o
  // banco em memória para vazio, para o salvamento de saída não
  // reescrever os dados apagados.
  const wipeLocalDataForClose = useCallback(async () => {
    try {
      await saveChainRef.current;
    } catch {
      // Gravação pendente falhou: apaga mesmo assim.
    }
    latestDbRef.current = EMPTY_SCHOOL_DATA;
    setDb(EMPTY_SCHOOL_DATA);
    dbReadyRef.current = false;
    await clearAllLocalData();
  }, []);

  useEffect(() => {
    const isTauri =
      typeof window !== 'undefined' &&
      !!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    if (!isTauri) {
      const handler = (e: BeforeUnloadEvent) => {
        e.preventDefault();
        e.returnValue = '';
      };
      window.addEventListener('beforeunload', handler);
      return () => window.removeEventListener('beforeunload', handler);
    }
    let unlisten: (() => void) | undefined;
    void (async () => {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const win = getCurrentWindow();
        unlisten = await win.onCloseRequested(async (event) => {
          // Fechamento já decidido (Sim/Não): deixa fechar.
          if (closeHandledRef.current) return;

          // Pergunta primeiro, decide depois. O fechamento original fica
          // esperando a resposta — não se impede nada ainda.
          setCloseNotice(null);
          setCloseSavePromptOpen(true);
          for (;;) {
            const choice = await new Promise<'yes' | 'no' | 'cancel'>((resolve) => {
              closeDecisionRef.current = { resolve };
            });
            closeDecisionRef.current = null;

            if (choice === 'cancel') {
              event.preventDefault();
              setCloseSavePromptOpen(false);
              return;
            }

            if (choice === 'yes') {
              // Backup com a janelinha do Windows para escolher onde salvar.
              const result = await saveFile({
                filename: `docescolar-backup-2027-2040-${new Date().toISOString().slice(0, 10)}.json`,
                data: JSON.stringify(latestDbRef.current),
                title: 'Salvar backup do DocEscolar antes de fechar',
                filterName: 'Backup DocEscolar',
                extensions: ['json'],
              });
              if (result.status === 'cancelled') {
                // Desistiu de salvar: não fecha e não apaga nada.
                // Pergunta de novo, avisando o que aconteceu.
                setCloseNotice(
                  'Você cancelou o salvamento. Escolha de novo ou clique em “Não, fechar sem salvar”.'
                );
                continue;
              }
            }

            // Sim (backup salvo) ou Não: apaga tudo e deixa fechar.
            closeHandledRef.current = true;
            setCloseSavePromptOpen(false);
            try {
              await wipeLocalDataForClose();
            } catch {
              // Apagar falhou em algum ponto: fecha mesmo assim, pois o
              // usuário já decidiu fechar.
            }
            // Rede de segurança: se o fechamento original não acontecer
            // sozinho, tenta fechar de novo (a decisão já foi tomada, então
            // o pedido passa direto). Se a janela já fechou, nada acontece.
            window.setTimeout(() => {
              void win
                .close()
                .catch(() => win.destroy().catch(() => undefined));
            }, 1500);
            return;
          }
        });
      } catch {
        // Sem Tauri por aqui: ignora, o beforeunload não se aplica.
      }
    })();
    return () => {
      unlisten?.();
    };
  }, [wipeLocalDataForClose]);

  // Botões do diálogo de fechar: só resolvem a escolha. Quem faz o
  // trabalho (salvar/apagar/fechar) é o pedido de fechar, acima.
  const handleCloseSaveYes = useCallback(() => {
    closeDecisionRef.current?.resolve('yes');
  }, []);

  const handleCloseSaveNo = useCallback(() => {
    closeDecisionRef.current?.resolve('no');
  }, []);

  const handleCloseCancel = useCallback(() => {
    closeDecisionRef.current?.resolve('cancel');
  }, []);

  // Debounce search input for smooth performance up to 5,000 students on older CPUs
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchInput), 180);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Immediate save pipeline: writes sync localStorage mirror immediately and saves to IndexedDB
  // sequentially without any 450ms debounce. Never swallows save errors.
  const enqueueSave = useCallback((snapshot: SchoolDatabase, options?: SaveDatabaseOptions) => {
    if (!dbReadyRef.current) return;
    pendingSaveOptionsRef.current = options;
    const stamped: SchoolDatabase = {
      ...snapshot,
      savedAt: new Date().toISOString(),
    };
    latestDbRef.current = stamped;

    // Synchronous mirror ensures closing the tab immediately after an edit never loses data
    try {
      writeSyncMirror(stamped);
    } catch {
      // IndexedDB attempt below will still run and surface any fatal storage error
    }

    setIsSaving(true);
    saveChainRef.current = saveChainRef.current
      .then(async () => {
        const savedDb = await saveDatabaseAsync(stamped, options);
        setLastSavedAt(savedDb.savedAt || stamped.savedAt || null);
        setSaveError(null);
      })
      .catch((err) => {
        const msg =
          err instanceof Error
            ? err.message
            : 'Falha ao salvar os dados no armazenamento local do navegador.';
        setSaveError(msg);
      })
      .finally(() => {
        setIsSaving(false);
      });
  }, []);

  const commitDbUpdate = useCallback(
    (
      updater: (prev: SchoolDatabase) => SchoolDatabase,
      options?: SaveDatabaseOptions
    ) => {
      if (!dbReadyRef.current) return;
      const { db: computed } = assignMissingDiaryNumbers(updater(latestDbRef.current));
      latestDbRef.current = computed;
      setDb(computed);
      enqueueSave(computed, options);
    },
    [enqueueSave]
  );

  const handleRetrySave = useCallback(() => {
    if (!dbReadyRef.current) return;
    enqueueSave(latestDbRef.current, pendingSaveOptionsRef.current);
  }, [enqueueSave]);

  const loadFromStorage = useCallback(async () => {
    setLoadError(null);
    setInvalidYearCancelled(false);
    setDbReady(false);
    const result = await loadDatabaseAsync();
    if (!result.ok) {
      // Invalid year in the stored data: do NOT remap silently. Ask first.
      if ('invalidYears' in result && result.invalidYears) {
        setPendingInvalidYear({ info: result.invalidYears, raw: result.pendingRaw });
        setInvalidYearCancelled(false);
        setLoadError(null);
        setDbReady(false);
        return;
      }
      // Lock saving: do NOT set dbReady=true and do NOT overwrite existing storage
      setLoadError(result.error);
      setDbReady(false);
      return;
    }

    const { db: hydrated, changed: backfilled } = assignMissingDiaryNumbers(result.data);
    latestDbRef.current = hydrated;
    setDb(hydrated);
    setSystemWarnings(result.warnings);
    setLastSavedAt(result.lastSavedAt || hydrated.savedAt || null);
    setSaveError(null);
    dbReadyRef.current = true;
    setDbReady(true);

    // If missing diary numbers were backfilled on an existing database, persist safely
    const hadData = hydrated.classes.length > 0 || hydrated.students.length > 0;
    if (hadData && backfilled) {
      enqueueSave(hydrated);
    }
  }, [enqueueSave]);

  // User confirmed opening data with an invalid year: only NOW remap to 2027.
  const handleConfirmInvalidYear = useCallback(() => {
    if (!pendingInvalidYear) return;
    const result = confirmInvalidYearLoad(pendingInvalidYear.raw);
    if (!result.ok) {
      setLoadError(result.error);
      setPendingInvalidYear(null);
      return;
    }
    const { db: hydrated } = assignMissingDiaryNumbers(result.data);
    latestDbRef.current = hydrated;
    setDb(hydrated);
    setSystemWarnings(result.warnings);
    setLastSavedAt(result.lastSavedAt || hydrated.savedAt || null);
    setSaveError(null);
    setPendingInvalidYear(null);
    setInvalidYearCancelled(false);
    dbReadyRef.current = true;
    setDbReady(true);
    // Persist the confirmed remap immediately so the decision sticks even
    // if the user closes the tab without making another edit.
    const hadData = hydrated.classes.length > 0 || hydrated.students.length > 0;
    if (hadData) {
      enqueueSave(hydrated);
    }
  }, [pendingInvalidYear, enqueueSave]);

  // User cancelled: nothing is saved or remapped. The confirmation stays
  // available through "Tentar novamente"; the raw data can be exported.
  const handleCancelInvalidYear = useCallback(() => {
    setInvalidYearCancelled(true);
    setLoadError(
      'Você escolheu não abrir os dados com ano inválido. Nada foi apagado nem alterado. Exporte um backup dos dados salvos ou tente abrir novamente.'
    );
  }, []);

  const handleExportInvalidYearBackup = useCallback(() => {
    if (!pendingInvalidYear) return;
    void (async () => {
      const { result } = await exportEmergencyBackupJSON(pendingInvalidYear.raw);
      if (result.status === 'cancelled') {
        setSystemWarnings((prev) => [
          ...prev,
          'Salvamento cancelado. O backup dos dados com ano inválido não foi salvo.',
        ]);
      }
    })();
  }, [pendingInvalidYear]);

  // Hydrate from IndexedDB on mount
  useEffect(() => {
    void loadFromStorage();
  }, [loadFromStorage]);

  // Synchronous mirror flush on tab close / hide (only if DB loaded cleanly)
  useEffect(() => {
    const flush = () => {
      if (!dbReadyRef.current) return;
      try {
        writeSyncMirror(latestDbRef.current);
      } catch {
        // Ignore quota error during unload
      }
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  const classesForYear = useMemo(
    () =>
      db.classes
        .filter((c) => c.schoolYear === selectedYear)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true })),
    [db.classes, selectedYear]
  );

  const studentsForYear = useMemo(
    () => db.students.filter((s) => s.schoolYear === selectedYear),
    [db.students, selectedYear]
  );

  const classMap = useMemo(
    () => new Map(db.classes.map((cls) => [cls.id, cls])),
    [db.classes]
  );

  const orphanStudents = useMemo(
    () => db.students.filter((s) => !classMap.has(s.classId)),
    [db.students, classMap]
  );

  const selectedClass =
    selectedClassId === 'all'
      ? null
      : (classesForYear.find((c) => c.id === selectedClassId) ?? null);

  useEffect(() => {
    if (selectedClassId !== 'all' && !classesForYear.some((c) => c.id === selectedClassId)) {
      setSelectedClassId('all');
    }
  }, [classesForYear, selectedClassId]);

  // Build roster items:
  // - Specific class view: includes active students + crossed-out transferred students with preserved diary numbers
  // - All classes view: includes each active student once with their current class diary number
  const rosterInScope = useMemo<RosterItem[]>(() => {
    if (selectedClassId !== 'all') {
      return buildClassRoster(
        selectedClassId,
        selectedYear,
        studentsForYear,
        undefined,
        selectedClass?.nextDiaryNumber
      );
    }

    const highWaterMap = new Map<string, number | undefined>(
      classesForYear.map((c) => [c.id, c.nextDiaryNumber])
    );

    const activeNumbers = buildActiveDiaryNumberMap(
      selectedYear,
      classesForYear.map((c) => c.id),
      studentsForYear,
      undefined,
      highWaterMap
    );

    return studentsForYear.map((s) => ({
      key: `active_${s.id}_${s.classId}`,
      student: s,
      classId: s.classId,
      isCut: false,
      joinedAt: s.classJoinedAt || s.enrolledAt,
      cutAt: null,
      movedToClassName: null,
      transferredFromClassName: s.transferredFromClassName,
      diaryNumber: s.diaryNumber ?? activeNumbers.get(s.id) ?? null,
    }));
  }, [selectedClassId, selectedClass, selectedYear, classesForYear, studentsForYear]);

  const filteredRoster = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    const list = rosterInScope.filter((item) => {
      const student = item.student;
      if (query) {
        const clsName = classMap.get(item.classId)?.name.toLowerCase() ?? '';
        const dest = student.status.transferido.destination.toLowerCase();
        const progSubj = student.status.progressaoParcial.subjects.toLowerCase();
        const numStr = item.diaryNumber !== null ? String(item.diaryNumber) : '';
        const matchesQuery =
          student.name.toLowerCase().includes(query) ||
          clsName.includes(query) ||
          dest.includes(query) ||
          progSubj.includes(query) ||
          numStr === query;
        if (!matchesQuery) return false;
      }

      if (filterMode === 'all') return true;
      if (filterMode === 'pending') return !getDocumentProgress(student).isComplete;
      if (filterMode === 'complete') return getDocumentProgress(student).isComplete;
      if (filterMode === 'afterMay') return requiresBoletimAnterior(student.enrolledAt);
      if (filterMode === 'suportePedagogico') return student.status.suportePedagogico.active;
      if (filterMode === 'progressaoParcial') return student.status.progressaoParcial.active;
      if (filterMode === 'transferido') return student.status.transferido.active;
      if (filterMode === 'deixouDeFrequentar') return student.status.deixouDeFrequentar.active;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'nameAsc') return compareStudentNames(a.student.name, b.student.name);
      if (sortMode === 'nameDesc') return compareStudentNames(b.student.name, a.student.name);
      if (sortMode === 'diaryNumber') {
        const na = a.diaryNumber ?? Number.MAX_SAFE_INTEGER;
        const nb = b.diaryNumber ?? Number.MAX_SAFE_INTEGER;
        if (na !== nb) return na - nb;
        return compareStudentNames(a.student.name, b.student.name);
      }
      if (sortMode === 'enrolledDesc') {
        return b.student.enrolledAt.localeCompare(a.student.enrolledAt);
      }
      const pendingDiff =
        getDocumentProgress(b.student).pending - getDocumentProgress(a.student).pending;
      return pendingDiff !== 0
        ? pendingDiff
        : compareStudentNames(a.student.name, b.student.name);
    });
  }, [rosterInScope, debouncedSearch, filterMode, sortMode, classMap]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedYear, selectedClassId, debouncedSearch, filterMode, sortMode, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRoster.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRoster = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRoster.slice(start, start + pageSize);
  }, [filteredRoster, safePage, pageSize]);

  useEffect(() => {
    if (paginatedRoster.length === 0) {
      setSelectedRosterKey(null);
      return;
    }
    const stillVisible = paginatedRoster.some((r) => r.key === selectedRosterKey);
    if (!stillVisible) {
      setSelectedRosterKey(paginatedRoster[0].key);
    }
  }, [paginatedRoster, selectedRosterKey]);

  const selectedRosterItem = useMemo(
    () => rosterInScope.find((r) => r.key === selectedRosterKey) ?? null,
    [rosterInScope, selectedRosterKey]
  );

  // Summary counts active students only (cut rows from class transfer do not inflate KPIs)
  const summary = useMemo(() => {
    let total = 0;
    let complete = 0;
    let pending = 0;
    let afterMay = 0;
    let suportePedagogico = 0;
    let progressaoParcial = 0;
    let transferido = 0;
    let deixou = 0;

    for (let i = 0; i < rosterInScope.length; i++) {
      const item = rosterInScope[i];
      if (item.isCut) continue;
      const s = item.student;
      total += 1;
      if (getDocumentProgress(s).isComplete) complete += 1;
      else pending += 1;
      if (requiresBoletimAnterior(s.enrolledAt)) afterMay += 1;
      if (s.status.suportePedagogico.active) suportePedagogico += 1;
      if (s.status.progressaoParcial.active) progressaoParcial += 1;
      if (s.status.transferido.active) transferido += 1;
      if (s.status.deixouDeFrequentar.active) deixou += 1;
    }

    return {
      total,
      complete,
      pending,
      completionRate: total > 0 ? Math.round((complete / total) * 100) : 0,
      afterMay,
      suportePedagogico,
      progressaoParcial,
      transferido,
      deixou,
    };
  }, [rosterInScope]);

  const classCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (let i = 0; i < studentsForYear.length; i++) {
      const cid = studentsForYear[i].classId;
      counts.set(cid, (counts.get(cid) ?? 0) + 1);
    }
    return counts;
  }, [studentsForYear]);

  const previousYearClasses = useMemo(() => {
    const prevYr = (selectedYear - 1) as SchoolYear;
    return db.classes.filter((c) => c.schoolYear === prevYr);
  }, [db.classes, selectedYear]);

  const yearCount = studentsForYear.length;
  const yearCapacityPercent = Math.min(100, Math.round((yearCount / MAX_STUDENTS_PER_YEAR) * 100));
  const yearIndex = SCHOOL_YEARS.indexOf(selectedYear);

  // Stable Callbacks (all mutations save immediately through commitDbUpdate)
  const handleUpdateAppearance = useCallback(
    (next: AppAppearance) => {
      commitDbUpdate((prev) => ({ ...prev, appearance: next }));
    },
    [commitDbUpdate]
  );

  const handleSaveClass = useCallback(
    (payload: { name: string; shift: SchoolClass['shift']; color?: string }) => {
      const targetKey = normalizeEntityKey(payload.name);
      if (editingClass) {
        commitDbUpdate((prev) => {
          const isDup = prev.classes.some(
            (c) =>
              c.schoolYear === editingClass.schoolYear &&
              c.id !== editingClass.id &&
              normalizeEntityKey(c.name) === targetKey &&
              c.shift === payload.shift
          );
          if (isDup) return prev;
          return {
            ...prev,
            classes: prev.classes.map((c) =>
              c.id === editingClass.id
                ? { ...c, name: payload.name, shift: payload.shift, color: payload.color }
                : c
            ),
          };
        });
        setEditingClass(null);
        return;
      }

      const newClass: SchoolClass = {
        id: createId(`turma_${selectedYear}`),
        name: payload.name,
        shift: payload.shift,
        schoolYear: selectedYear,
        color: payload.color,
        createdAt: new Date().toISOString(),
        nextDiaryNumber: 1,
      };
      let added = false;
      commitDbUpdate((prev) => {
        const isDup = prev.classes.some(
          (c) =>
            c.schoolYear === selectedYear &&
            normalizeEntityKey(c.name) === targetKey &&
            c.shift === payload.shift
        );
        if (isDup) return prev;
        added = true;
        return { ...prev, classes: [...prev.classes, newClass] };
      });
      if (added) {
        setSelectedClassId(newClass.id);
        setMobileSidebarOpen(false);
      }
    },
    [editingClass, selectedYear, commitDbUpdate]
  );

  const handleCopyPreviousYearClasses = useCallback(() => {
    if (previousYearClasses.length === 0) return;
    const now = new Date().toISOString();
    commitDbUpdate((prev) => {
      const existingKeys = new Set(
        prev.classes
          .filter((c) => c.schoolYear === selectedYear)
          .map((c) => `${normalizeEntityKey(c.name)}|${c.shift}`)
      );
      const cloned: SchoolClass[] = previousYearClasses
        .filter((cls) => !existingKeys.has(`${normalizeEntityKey(cls.name)}|${cls.shift}`))
        .map((cls) => ({
          id: createId(`turma_${selectedYear}`),
          name: cls.name,
          shift: cls.shift,
          schoolYear: selectedYear,
          color: cls.color,
          createdAt: now,
          nextDiaryNumber: 1,
        }));
      if (cloned.length === 0) return prev;
      return { ...prev, classes: [...prev.classes, ...cloned] };
    });
    setSelectedClassId('all');
  }, [previousYearClasses, selectedYear, commitDbUpdate]);

  // Deletes the class for real. Only called from the "Confirmar exclusão"
  // button, AFTER the safety backup was downloaded in the step below.
  const deleteClassNow = useCallback(
    (classId: string) => {
      commitDbUpdate(
        (prev) => ({
          ...prev,
          classes: prev.classes.filter((c) => c.id !== classId),
          students: prev.students
            .filter((s) => s.classId !== classId)
            .map((s) => ({
              ...s,
              previousClasses: s.previousClasses.filter((p) => p.classId !== classId),
            })),
        }),
        { allowEmptyOverwrite: true }
      );
      if (selectedClassId === classId) {
        setSelectedClassId('all');
      }
      setDeletingClassId(null);
    },
    [selectedClassId, commitDbUpdate]
  );

  // 1st click on "Excluir" (turma): ONLY downloads the safety backup and
  // opens the confirmation. Nothing is deleted here. No .exe, o backup
  // abre a janelinha do Windows para escolher onde salvar: se o usuário
  // cancelar, nada acontece (nem backup, nem confirmação, nem exclusão).
  const handleStartDeleteClass = useCallback((classId: string) => {
    const currentSnapshot = latestDbRef.current;
    const cls = currentSnapshot.classes.find((c) => c.id === classId);
    if (!cls) {
      setDeletingClassId(null);
      return;
    }
    const count = currentSnapshot.students.filter((s) => s.classId === classId).length;
    void (async () => {
      const { result, filename } = await exportAutoBackupJSON(currentSnapshot, 'excluir');
      if (result.status === 'cancelled') {
        setDeletingClassId(null);
        setSystemWarnings((prev) => [
          ...prev,
          'Exclusão cancelada: o backup de segurança não foi salvo, então a turma não foi apagada.',
        ]);
        return;
      }
      setPendingDelete({
        kind: 'class',
        id: classId,
        label: `${cls.name} (${cls.shift})`,
        detail: `${count} aluno(s) serão apagados junto com a turma.`,
        backupFile: filename,
      });
      setDeletingClassId(null);
    })();
  }, []);

  // "Cancelar" on the backup confirmation: deletes nothing, clears the state.
  const handleCancelPendingDelete = useCallback(() => {
    setPendingDelete(null);
  }, []);

  const handleRecoverOrphanStudents = useCallback(() => {
    commitDbUpdate((prev) => {
      const validIds = new Set(prev.classes.map((c) => c.id));
      const orphans = prev.students.filter((s) => !validIds.has(s.classId));
      if (orphans.length === 0) return prev;

      const now = new Date().toISOString();
      const nextClasses = [...prev.classes];
      const recoveredClassByYear = new Map<SchoolYear, string>();

      for (const orphan of orphans) {
        if (!recoveredClassByYear.has(orphan.schoolYear)) {
          const existingRec = nextClasses.find(
            (c) =>
              c.schoolYear === orphan.schoolYear &&
              normalizeEntityKey(c.name) === normalizeEntityKey('Turma recuperada')
          );
          if (existingRec) {
            recoveredClassByYear.set(orphan.schoolYear, existingRec.id);
          } else {
            const newId = createId(`turma_rec_${orphan.schoolYear}`);
            nextClasses.push({
              id: newId,
              name: 'Turma recuperada',
              shift: 'Manhã',
              schoolYear: orphan.schoolYear,
              createdAt: now,
              nextDiaryNumber: 1,
            });
            recoveredClassByYear.set(orphan.schoolYear, newId);
          }
        }
      }

      const nextStudents = prev.students.map((s) => {
        if (validIds.has(s.classId)) return s;
        const targetId = recoveredClassByYear.get(s.schoolYear);
        if (!targetId) return s;
        return {
          ...s,
          classId: targetId,
          history: [
            {
              id: createId('h'),
              timestamp: now,
              action: 'Aluno recuperado automaticamente para "Turma recuperada"',
            },
            ...s.history.slice(0, 19),
          ],
        };
      });

      return { ...prev, classes: nextClasses, students: nextStudents };
    });
  }, [commitDbUpdate]);

  const handleSaveStudent = useCallback(
    (payload: { name: string; classId: string; enrolledAt: string; nameColor?: string }) => {
      const now = new Date().toISOString();
      const clsName = classMap.get(payload.classId)?.name ?? 'Turma';
      const cleanedName = sanitizeStudentName(payload.name) || payload.name.trim();
      const nameKey = normalizeEntityKey(cleanedName);

      if (editingStudent) {
        commitDbUpdate((prev) => {
          const isDup = prev.students.some(
            (s) =>
              s.id !== editingStudent.id &&
              s.schoolYear === editingStudent.schoolYear &&
              s.classId === editingStudent.classId &&
              normalizeEntityKey(s.name) === nameKey
          );
          if (isDup) return prev;
          return {
            ...prev,
            students: prev.students.map((s) => {
              if (s.id !== editingStudent.id) return s;
              const dateChanged = s.enrolledAt !== payload.enrolledAt;
              return {
                ...s,
                name: cleanedName,
                nameColor: payload.nameColor,
                enrolledAt: payload.enrolledAt,
                // Preserve persisted diaryNumber! Renaming never shifts diary numbers.
                diaryNumber: s.diaryNumber ?? null,
                // If never transferred between classes, keep classJoinedAt synced with enrolledAt
                classJoinedAt:
                  dateChanged && s.previousClasses.length === 0
                    ? payload.enrolledAt
                    : s.classJoinedAt,
                history: [
                  {
                    id: createId('h'),
                    timestamp: now,
                    action: `Atualizou cadastro (${clsName} · matrícula ${formatDateBR(payload.enrolledAt)})`,
                  },
                  ...s.history.slice(0, 19),
                ],
              };
            }),
          };
        });
        setEditingStudent(null);
        return;
      }

      const newStudent: Student = {
        id: createId('alu'),
        name: cleanedName,
        nameColor: payload.nameColor,
        classId: payload.classId,
        schoolYear: selectedYear,
        enrolledAt: payload.enrolledAt,
        classJoinedAt: payload.enrolledAt,
        diaryNumber: null,
        transferredFromClassName: null,
        previousClasses: [],
        createdAt: now,
        documents: createEmptyDocuments(),
        status: {
          suportePedagogico: { active: false, recordedAt: null },
          progressaoParcial: { active: false, recordedAt: null, subjects: '' },
          transferido: { active: false, recordedAt: null, destination: '' },
          deixouDeFrequentar: { active: false, recordedAt: null },
        },
        history: [
          {
            id: createId('h'),
            timestamp: now,
            action: `Aluno cadastrado na turma ${clsName} (matrícula em ${formatDateBR(payload.enrolledAt)})`,
          },
        ],
      };

      let added = false;
      commitDbUpdate((prev) => {
        const isDup = prev.students.some(
          (s) =>
            s.schoolYear === selectedYear &&
            s.classId === payload.classId &&
            normalizeEntityKey(s.name) === nameKey
        );
        if (isDup) return prev;
        added = true;
        return { ...prev, students: [...prev.students, newStudent] };
      });
      if (added) {
        if (selectedClassId !== 'all' && selectedClassId !== payload.classId) {
          setSelectedClassId(payload.classId);
        }
        setSelectedRosterKey(`active_${newStudent.id}_${newStudent.classId}`);
        setFilterMode('all');
        setSearchInput('');
        setDebouncedSearch('');
      }
    },
    [classMap, editingStudent, selectedYear, selectedClassId, commitDbUpdate]
  );

  const handleChangeStudentColor = useCallback(
    (studentId: string, color: string) => {
      commitDbUpdate((prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === studentId ? { ...s, nameColor: color || undefined } : s
        ),
      }));
    },
    [commitDbUpdate]
  );

  const handleSaveBulkStudents = useCallback(
    (payload: { names: string[]; classId: string; enrolledAt: string }) => {
      const now = new Date().toISOString();
      const clsName = classMap.get(payload.classId)?.name ?? 'Turma';
      const remaining = Math.max(0, MAX_STUDENTS_PER_YEAR - yearCount);

      let firstInserted: Student | null = null;
      commitDbUpdate((prev) => {
        const existingKeys = new Set(
          prev.students
            .filter((s) => s.schoolYear === selectedYear && s.classId === payload.classId)
            .map((s) => normalizeEntityKey(s.name))
        );
        const batchKeys = new Set<string>();
        const uniqueNames: string[] = [];

        for (const raw of payload.names) {
          const cleaned = sanitizeStudentName(raw);
          if (!cleaned) continue;
          const key = normalizeEntityKey(cleaned);
          if (!key || existingKeys.has(key) || batchKeys.has(key)) continue;
          batchKeys.add(key);
          uniqueNames.push(cleaned);
          if (uniqueNames.length >= remaining) break;
        }

        if (uniqueNames.length === 0) return prev;

        const batch: Student[] = uniqueNames.map((studentName) => ({
          id: createId('alu'),
          name: studentName,
          classId: payload.classId,
          schoolYear: selectedYear,
          enrolledAt: payload.enrolledAt,
          classJoinedAt: payload.enrolledAt,
          diaryNumber: null,
          transferredFromClassName: null,
          previousClasses: [],
          createdAt: now,
          documents: createEmptyDocuments(),
          status: {
            suportePedagogico: { active: false, recordedAt: null },
            progressaoParcial: { active: false, recordedAt: null, subjects: '' },
            transferido: { active: false, recordedAt: null, destination: '' },
            deixouDeFrequentar: { active: false, recordedAt: null },
          },
          history: [
            {
              id: createId('h'),
              timestamp: now,
              action: `Cadastrado em lote na turma ${clsName} (matrícula em ${formatDateBR(payload.enrolledAt)})`,
            },
          ],
        }));

        firstInserted = batch[0] ?? null;
        return { ...prev, students: [...prev.students, ...batch] };
      });

      if (firstInserted) {
        const inserted = firstInserted as Student;
        if (selectedClassId !== 'all' && selectedClassId !== payload.classId) {
          setSelectedClassId(payload.classId);
        }
        setSelectedRosterKey(`active_${inserted.id}_${inserted.classId}`);
        setFilterMode('all');
        setSearchInput('');
        setDebouncedSearch('');
      }
    },
    [classMap, yearCount, selectedYear, selectedClassId, commitDbUpdate]
  );

  const handleConfirmClassTransfer = useCallback(
    (studentId: string, targetClassId: string, transferDate: string) => {
      const now = new Date().toISOString();
      commitDbUpdate((prev) => {
        const clsLookup = new Map(prev.classes.map((c) => [c.id, c]));
        const targetCls = clsLookup.get(targetClassId);
        const student = prev.students.find((s) => s.id === studentId);
        if (!targetCls || !student || student.classId === targetClassId) return prev;

        if (validateTransferDate(transferDate, student)) return prev;

        // Prevent duplicate name in destination class
        const sKey = normalizeEntityKey(student.name);
        const hasDup = prev.students.some(
          (other) =>
            other.id !== student.id &&
            other.schoolYear === student.schoolYear &&
            other.classId === targetClassId &&
            normalizeEntityKey(other.name) === sKey
        );
        if (hasDup) return prev;

        const oldClassId = student.classId;
        const oldCls = clsLookup.get(oldClassId);
        const oldLabel = oldCls ? `${oldCls.name} (${oldCls.shift})` : 'Turma anterior';
        const targetLabel = `${targetCls.name} (${targetCls.shift})`;

        // Resolve persisted diary number in old class so the cut row keeps it permanently
        let preservedOldNumber: number | null =
          typeof student.diaryNumber === 'number' && student.diaryNumber > 0
            ? student.diaryNumber
            : null;
        if (preservedOldNumber === null) {
          const yearStudents = prev.students.filter((s) => s.schoolYear === student.schoolYear);
          const roster = buildClassRoster(
            oldClassId,
            student.schoolYear,
            yearStudents,
            undefined,
            oldCls?.nextDiaryNumber
          );
          const match = roster.find((r) => !r.isCut && r.student.id === student.id);
          preservedOldNumber = match?.diaryNumber ?? null;
        }

        const nextClasses = prev.classes.map((c) => {
          if (c.id !== oldClassId || preservedOldNumber === null) return c;
          const currentNext = c.nextDiaryNumber ?? 1;
          return {
            ...c,
            nextDiaryNumber: Math.max(currentNext, preservedOldNumber + 1),
          };
        });

        const nextStudents = prev.students.map((s) => {
          if (s.id !== studentId) return s;
          return {
            ...s,
            classId: targetClassId,
            classJoinedAt: transferDate,
            // Clear diaryNumber so assignMissingDiaryNumbers allocates a fresh number in the new class
            diaryNumber: null,
            transferredFromClassName: oldLabel,
            previousClasses: [
              ...s.previousClasses,
              {
                classId: oldClassId,
                className: oldLabel,
                joinedAt: s.classJoinedAt || s.enrolledAt,
                cutAt: transferDate,
                movedToClassId: targetClassId,
                movedToClassName: targetLabel,
                diaryNumber: preservedOldNumber,
              },
            ],
            history: [
              {
                id: createId('h'),
                timestamp: now,
                action: `Transferido de turma: ${oldLabel} → ${targetLabel} em ${formatDateBR(transferDate)}`,
              },
              ...s.history.slice(0, 19),
            ],
          };
        });

        return {
          ...prev,
          classes: nextClasses,
          students: nextStudents,
        };
      });
    },
    [commitDbUpdate]
  );

  // Deletes the student for real. Only called from the "Confirmar exclusão"
  // button, AFTER the safety backup was downloaded in the step below.
  const deleteStudentNow = useCallback(
    (studentId: string) => {
      commitDbUpdate(
        (prev) => {
          const target = prev.students.find((s) => s.id === studentId);
          if (!target) return prev;

          // Keep high-water mark so the deleted student's diary number is NEVER reused
          const deletedNum =
            typeof target.diaryNumber === 'number' && target.diaryNumber > 0
              ? target.diaryNumber
              : null;

          const nextClasses = prev.classes.map((c) => {
            if (c.id !== target.classId || deletedNum === null) return c;
            const currentNext = c.nextDiaryNumber ?? 1;
            return {
              ...c,
              nextDiaryNumber: Math.max(currentNext, deletedNum + 1),
            };
          });

          return {
            ...prev,
            classes: nextClasses,
            students: prev.students.filter((s) => s.id !== studentId),
          };
        },
        { allowEmptyOverwrite: true }
      );
      setMobileDetailOpen(false);
    },
    [commitDbUpdate]
  );

  // 1st click on "Excluir" (aluno): ONLY downloads the safety backup and
  // opens the confirmation. Nothing is deleted here. Se o usuário cancelar
  // a janelinha de salvar o backup, nada acontece (nem backup, nem
  // confirmação, nem exclusão).
  const handleDeleteStudent = useCallback(
    (studentId: string) => {
      const currentSnapshot = latestDbRef.current;
      const target = currentSnapshot.students.find((s) => s.id === studentId);
      if (!target) {
        setMobileDetailOpen(false);
        return;
      }
      void (async () => {
        const { result, filename } = await exportAutoBackupJSON(currentSnapshot, 'excluir');
        if (result.status === 'cancelled') {
          setSystemWarnings((prev) => [
            ...prev,
            'Exclusão cancelada: o backup de segurança não foi salvo, então o aluno não foi apagado.',
          ]);
          return;
        }
        setPendingDelete({
          kind: 'student',
          id: studentId,
          label: target.name,
          detail: 'O número do diário dele não será reutilizado.',
          backupFile: filename,
        });
      })();
    },
    []
  );

  // 2nd click ("Confirmar exclusão"): deletes the pending class or student.
  const handleConfirmPendingDelete = useCallback(() => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    if (target.kind === 'class') {
      deleteClassNow(target.id);
    } else {
      deleteStudentNow(target.id);
    }
  }, [pendingDelete, deleteClassNow, deleteStudentNow]);

  const handleToggleDocument = useCallback(
    (studentId: string, docKey: DocumentKey) => {
      const now = new Date().toISOString();
      const docLabel = ALL_DOCUMENTS.find((d) => d.key === docKey)?.label ?? docKey;

      commitDbUpdate((prev) => ({
        ...prev,
        students: prev.students.map((student) => {
          if (student.id !== studentId) return student;
          const nextDelivered = !(student.documents[docKey]?.delivered ?? false);

          return {
            ...student,
            documents: {
              ...student.documents,
              [docKey]: {
                delivered: nextDelivered,
                deliveredAt: nextDelivered ? now : null,
              },
            },
            history: [
              {
                id: createId('h'),
                timestamp: now,
                action: nextDelivered
                  ? `Registrou entrega: ${docLabel}`
                  : `Removeu marcação: ${docLabel}`,
              },
              ...student.history.slice(0, 19),
            ],
          };
        }),
      }));
    },
    [commitDbUpdate]
  );

  const handleToggleStatus = useCallback(
    (studentId: string, statusKey: StatusKey) => {
      const now = new Date().toISOString();
      const label = STATUS_LABELS[statusKey];

      commitDbUpdate((prev) => ({
        ...prev,
        students: prev.students.map((student) => {
          if (student.id !== studentId) return student;
          const nextActive = !student.status[statusKey].active;

          if (statusKey === 'progressaoParcial') {
            return {
              ...student,
              status: {
                ...student.status,
                progressaoParcial: {
                  ...student.status.progressaoParcial,
                  active: nextActive,
                  recordedAt: nextActive ? now : null,
                },
              },
              history: [
                {
                  id: createId('h'),
                  timestamp: now,
                  action: nextActive
                    ? 'Marcou ocorrência: Progressão Parcial'
                    : 'Removeu ocorrência: Progressão Parcial',
                },
                ...student.history.slice(0, 19),
              ],
            };
          }

          if (statusKey === 'transferido') {
            // Activating Transferido requires a non-empty destination via handleConfirmTransferStatus
            if (nextActive) return student;
            // Unchecking Transferido clears destination
            return {
              ...student,
              status: {
                ...student.status,
                transferido: {
                  active: false,
                  recordedAt: null,
                  destination: '',
                },
              },
              history: [
                {
                  id: createId('h'),
                  timestamp: now,
                  action: 'Removeu ocorrência: Transferido',
                },
                ...student.history.slice(0, 19),
              ],
            };
          }

          if (statusKey === 'deixouDeFrequentar') {
            // Mutual exclusion: cannot mark Deixou de Frequentar while Transferido is active
            if (nextActive && student.status.transferido.active) {
              return student;
            }
          }

          return {
            ...student,
            status: {
              ...student.status,
              [statusKey]: {
                active: nextActive,
                recordedAt: nextActive ? now : null,
              },
            },
            history: [
              {
                id: createId('h'),
                timestamp: now,
                action: nextActive
                  ? `Marcou ocorrência: ${label}`
                  : `Removeu ocorrência: ${label}`,
              },
              ...student.history.slice(0, 19),
            ],
          };
        }),
      }));
    },
    [commitDbUpdate]
  );

  const handleConfirmTransferStatus = useCallback(
    (studentId: string, destination: string) => {
      const cleaned = destination.trim();
      if (!cleaned) return;
      const now = new Date().toISOString();

      commitDbUpdate((prev) => ({
        ...prev,
        students: prev.students.map((student) => {
          if (student.id !== studentId) return student;
          // Mutual exclusion: refuse activating Transferido while Deixou de Frequentar is active
          if (student.status.deixouDeFrequentar.active) return student;

          return {
            ...student,
            status: {
              ...student.status,
              transferido: {
                active: true,
                recordedAt: student.status.transferido.recordedAt || now,
                destination: cleaned,
              },
            },
            history: [
              {
                id: createId('h'),
                timestamp: now,
                action: `Marcou ocorrência: Transferido (outra escola) — Destino: ${cleaned}`,
              },
              ...student.history.slice(0, 19),
            ],
          };
        }),
      }));
    },
    [commitDbUpdate]
  );

  const handleUpdatePartialProgressionSubjects = useCallback(
    (studentId: string, subjects: string) => {
      const now = new Date().toISOString();
      commitDbUpdate((prev) => ({
        ...prev,
        students: prev.students.map((student) => {
          if (student.id !== studentId) return student;
          return {
            ...student,
            status: {
              ...student.status,
              progressaoParcial: {
                ...student.status.progressaoParcial,
                subjects,
              },
            },
            history: [
              {
                id: createId('h'),
                timestamp: now,
                action: subjects
                  ? `Informou disciplina(s) de Progressão Parcial: ${subjects}`
                  : 'Limpou disciplina(s) de Progressão Parcial',
              },
              ...student.history.slice(0, 19),
            ],
          };
        }),
      }));
    },
    [commitDbUpdate]
  );

  const handleUpdateTransferDestination = useCallback(
    (studentId: string, destination: string) => {
      const cleaned = destination.trim();
      if (!cleaned) return; // Never accept empty destination for active Transferido
      const now = new Date().toISOString();
      commitDbUpdate((prev) => ({
        ...prev,
        students: prev.students.map((student) => {
          if (student.id !== studentId || !student.status.transferido.active) return student;
          return {
            ...student,
            status: {
              ...student.status,
              transferido: {
                ...student.status.transferido,
                destination: cleaned,
              },
            },
            history: [
              {
                id: createId('h'),
                timestamp: now,
                action: `Informou destino da transferência: ${cleaned}`,
              },
              ...student.history.slice(0, 19),
            ],
          };
        }),
      }));
    },
    [commitDbUpdate]
  );

  const handleOpenNewStudent = useCallback(() => {
    if (classesForYear.length === 0) {
      setEditingClass(null);
      setClassModalOpen(true);
      return;
    }
    setEditingStudent(null);
    setStudentModalOpen(true);
  }, [classesForYear.length]);

  const handleSelectFromSpreadsheet = useCallback((key: string) => {
    setSelectedRosterKey(key);
    setWorkspaceView('ledger');
    setMobileDetailOpen(true);
  }, []);

  const handleEditStudentCallback = useCallback((s: Student) => {
    setEditingStudent(s);
    setStudentModalOpen(true);
  }, []);

  const handleOpenTransferClassCallback = useCallback((s: Student) => {
    setTransferStudent(s);
  }, []);

  const pageStartIndex = filteredRoster.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const pageEndIndex = Math.min(safePage * pageSize, filteredRoster.length);

  const paginationBar =
    filteredRoster.length > 0 ? (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 no-print">
        <div className="flex items-center gap-3">
          <span>
            Exibindo{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {pageStartIndex}–{pageEndIndex}
            </span>{' '}
            de{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {filteredRoster.length}
            </span>
          </span>
          <label className="hidden sm:inline-flex items-center gap-1.5 text-slate-500">
            <span>Por página:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono tabular-nums text-slate-800 focus:border-blue-700 focus:outline-none"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Anterior</span>
          </button>
          <span className="px-2 font-mono tabular-nums text-xs text-slate-700">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Próxima</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    ) : null;

  const sidebarContent = (
    <div className="flex h-full flex-col theme-sidebar text-slate-100 border-r">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10 shrink-0">
        <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap font-[var(--font-display)]">
          DocEscolar
        </span>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          aria-label="Fechar menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Ano Letivo Selector (2027–2040) */}
      <div className="px-4 py-4 border-b border-slate-800 shrink-0">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-400">Ano letivo</span>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">2027–2040</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={yearIndex <= 0}
            onClick={() => {
              if (yearIndex > 0) {
                setSelectedYear(SCHOOL_YEARS[yearIndex - 1]);
                setSelectedClassId('all');
              }
            }}
            className="rounded-lg border border-slate-700 bg-slate-950/60 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            aria-label="Ano anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <select
            aria-label="Selecionar ano letivo"
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(Number(e.target.value) as SchoolYear);
              setSelectedClassId('all');
            }}
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-center text-sm font-mono tabular-nums font-semibold text-white focus:border-blue-500 focus:outline-none cursor-pointer"
          >
            {SCHOOL_YEARS.map((yr) => (
              <option key={yr} value={yr} className="bg-slate-900 text-white">
                {yr}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={yearIndex >= SCHOOL_YEARS.length - 1}
            onClick={() => {
              if (yearIndex < SCHOOL_YEARS.length - 1) {
                setSelectedYear(SCHOOL_YEARS[yearIndex + 1]);
                setSelectedClassId('all');
              }
            }}
            className="rounded-lg border border-slate-700 bg-slate-950/60 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            aria-label="Próximo ano"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Annual Capacity Bar (up to 5,000 students/year) */}
        <div className="mt-3.5">
          <div className="flex items-baseline justify-between text-xs mb-1.5">
            <span className="text-slate-400">Capacidade {selectedYear}</span>
            <span className="font-mono tabular-nums text-slate-200">
              {yearCount.toLocaleString('pt-BR')} / {MAX_STUDENTS_PER_YEAR.toLocaleString('pt-BR')}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                yearCount >= MAX_STUDENTS_PER_YEAR
                  ? 'bg-red-500'
                  : yearCapacityPercent >= 85
                    ? 'bg-amber-400'
                    : 'bg-sky-400'
              }`}
              style={{ width: `${Math.max(yearCount > 0 ? 2 : 0, yearCapacityPercent)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Class Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <button
            type="button"
            onClick={() => {
              setSelectedClassId('all');
              setMobileSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
              selectedClassId === 'all'
                ? 'bg-white/12 text-white'
                : 'text-slate-300 hover:bg-white/6 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <FolderOpen className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="truncate">Todas as turmas</span>
            </span>
            <span className="font-mono tabular-nums text-xs text-slate-400">{yearCount}</span>
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between px-3 mb-2">
            <span className="text-xs font-medium text-slate-400">Turmas de {selectedYear}</span>
            <button
              type="button"
              onClick={() => {
                setEditingClass(null);
                setClassModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-sky-400 hover:bg-white/8 hover:text-sky-300 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova turma</span>
            </button>
          </div>

          {classesForYear.length === 0 ? (
            <div className="mx-1 rounded-lg border border-slate-800 bg-slate-950/40 p-3 text-xs text-slate-400 space-y-2.5">
              <p className="leading-relaxed">Nenhuma turma cadastrada para {selectedYear}.</p>
              {previousYearClasses.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyPreviousYearClasses}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-sky-400" />
                  <span>Copiar turmas de {selectedYear - 1}</span>
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-1">
              {classesForYear.map((cls) => {
                const isActive = selectedClassId === cls.id;
                const count = classCounts.get(cls.id) ?? 0;
                const isConfirmingDelete = deletingClassId === cls.id;

                return (
                  <li key={cls.id}>
                    {isConfirmingDelete ? (
                      <div className="rounded-lg border border-red-500/40 bg-red-950/60 px-3 py-2.5 text-xs">
                        <p className="font-medium text-red-200">
                          Excluir {cls.name} ({cls.shift}) e seus {count} aluno(s)?
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleStartDeleteClass(cls.id)}
                            className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingClassId(null)}
                            className="text-xs text-slate-300 hover:text-white cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`group flex items-center justify-between gap-1 rounded-lg px-3 py-2 ${
                          isActive
                            ? 'bg-white/12 text-white'
                            : 'text-slate-300 hover:bg-white/6 hover:text-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClassId(cls.id);
                            setMobileSidebarOpen(false);
                          }}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2 text-sm font-medium truncate">
                            {cls.color && (
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-white/30"
                                style={{ backgroundColor: cls.color }}
                              />
                            )}
                            <span className="truncate">{cls.name}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">{cls.shift}</div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingClass(cls);
                              setClassModalOpen(true);
                            }}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                            aria-label={`Editar turma ${cls.name}`}
                            title="Editar turma"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingClassId(cls.id)}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-red-400 cursor-pointer"
                            aria-label={`Excluir turma ${cls.name}`}
                            title="Excluir turma"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono tabular-nums text-xs text-slate-400 pl-1">
                            {count}
                          </span>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Bottom Utilities */}
      <div className="border-t border-white/10 p-3.5 space-y-2 shrink-0">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setAppearanceModalOpen(true)}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white cursor-pointer whitespace-nowrap"
          >
            <Palette className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Cores</span>
          </button>
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <span>Exportar</span>
          </button>
        </div>
        <PWAInstallButton variant="dark" />
        {/* Carimbo da versão: o usuário vê na hora qual versão está aberta. */}
        <p className="pt-1 text-center text-[11px] text-slate-400">{APP_VERSION_LABEL}</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex theme-canvas">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[276px] shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-950/45"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 w-[280px] max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 border-b theme-header px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              aria-label="Abrir turmas e anos"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Localização" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">Secretaria</span>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
                /
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-600 whitespace-nowrap">
                {selectedYear}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                /
              </span>
              <h1 className="flex items-center gap-2 text-base font-semibold text-slate-900 truncate">
                {selectedClass?.color && (
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: selectedClass.color }}
                  />
                )}
                <span className="truncate">
                  {selectedClass
                    ? `${selectedClass.name} · ${selectedClass.shift}`
                    : 'Todas as turmas'}
                </span>
              </h1>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {dbReady && (
              <div className="hidden lg:flex items-center gap-1.5 text-xs mr-1">
                {saveError ? (
                  <button
                    type="button"
                    onClick={handleRetrySave}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-800 hover:bg-red-100 cursor-pointer whitespace-nowrap"
                    title={saveError}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Erro ao salvar · Tentar novamente</span>
                  </button>
                ) : isSaving ? (
                  <span className="text-slate-500 whitespace-nowrap">Salvando...</span>
                ) : lastSavedAt ? (
                  <span className="inline-flex items-center gap-1 text-slate-500 whitespace-nowrap font-mono tabular-nums">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Salvo às {formatTimeHM(lastSavedAt)}</span>
                  </span>
                ) : null}
              </div>
            )}
            <button
              type="button"
              onClick={() => setAppearanceModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              title="Escolher cores e tema do aplicativo"
            >
              <Palette className="w-4 h-4 theme-accent-text" />
              <span className="hidden md:inline">Cores</span>
            </button>
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Exportar</span>
            </button>
            <button
              type="button"
              disabled={!dbReady}
              onClick={handleOpenNewStudent}
              className="inline-flex items-center gap-2 rounded-lg theme-accent-btn px-4 py-2 text-sm font-medium disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>Novo aluno</span>
            </button>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1440px] w-full mx-auto space-y-5">
          {/* Save error alert (visible on all viewports) */}
          {saveError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-900 no-print"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Não foi possível salvar a última alteração:</strong> {saveError}
                </div>
              </div>
              <button
                type="button"
                onClick={handleRetrySave}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            </div>
          )}

          {/* System warnings (e.g., out-of-range years or mirror recovery) */}
          {systemWarnings.length > 0 && (
            <div
              role="status"
              className="flex items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 no-print"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  {systemWarnings.map((w, idx) => (
                    <p key={idx}>{w}</p>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSystemWarnings([])}
                className="rounded p-1 text-amber-700 hover:bg-amber-100 cursor-pointer shrink-0"
                aria-label="Dispensar avisos"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Orphan students warning + one-click recovery */}
          {dbReady && orphanStudents.length > 0 && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 no-print"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>
                    {orphanStudents.length}{' '}
                    {orphanStudents.length === 1
                      ? 'aluno está sem turma válida'
                      : 'alunos estão sem turma válida'}
                  </strong>{' '}
                  (a turma original não foi encontrada). Recupere-os para que apareçam normalmente
                  nas listagens.
                </div>
              </div>
              <button
                type="button"
                onClick={handleRecoverOrphanStudents}
                className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 cursor-pointer whitespace-nowrap"
              >
                Recuperar em &quot;Turma recuperada&quot;
              </button>
            </div>
          )}
          {/* Print Header */}
          <div className="hidden print:block border-b border-slate-300 pb-3 mb-4">
            <h1 className="text-xl font-bold text-slate-900">
              DocEscolar — Controle de Documentação Escolar ({selectedYear})
            </h1>
            <p className="text-sm text-slate-600">
              {selectedClass
                ? `Turma: ${selectedClass.name} (${selectedClass.shift})`
                : 'Todas as turmas'}{' '}
              · Alunos ativos: {summary.total}
            </p>
          </div>

          {/* Single-Elevation Hairline KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 rounded-xl border theme-surface divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="px-3.5 py-3.5">
              <div className="text-xs font-medium text-slate-500">
                {selectedClass ? 'Ativos na turma' : `Alunos em ${selectedYear}`}
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-semibold font-mono tabular-nums text-slate-900">
                  {summary.total.toLocaleString('pt-BR')}
                </span>
                {!selectedClass && (
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    / {MAX_STUDENTS_PER_YEAR.toLocaleString('pt-BR')}
                  </span>
                )}
              </div>
            </div>
            <div className="px-3.5 py-3.5">
              <div className="text-xs font-medium text-slate-500">Doc. completa</div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-semibold font-mono tabular-nums text-emerald-700">
                  {summary.complete}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  ({summary.completionRate}%)
                </span>
              </div>
            </div>
            <div className="px-3.5 py-3.5">
              <div className="text-xs font-medium text-slate-500">Com pendências</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-amber-700">
                {summary.pending}
              </div>
            </div>
            <div className="px-3.5 py-3.5">
              <div className="text-xs font-medium text-slate-500">Maio+ (Boletim)</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {summary.afterMay}
              </div>
            </div>
            <div className="px-3.5 py-3.5">
              <div className="text-xs font-medium text-slate-500">Suporte Pedagógico</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-blue-700">
                {summary.suportePedagogico}
              </div>
            </div>
            <div className="px-3.5 py-3.5">
              <div className="text-xs font-medium text-slate-500">Progressão Parcial</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-violet-700">
                {summary.progressaoParcial}
              </div>
            </div>
            <div className="px-3.5 py-3.5">
              <div className="text-xs font-medium text-slate-500">Transf. / Abandono</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {summary.transferido} / {summary.deixou}
              </div>
            </div>
          </div>

          {/* Search, Filter, Sort & View Switcher */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
              <div className="relative w-full sm:w-72 shrink-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Buscar nome, nº, turma ou destino..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/80 p-1">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFilterMode(opt.key)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                      filterMode === opt.key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-start xl:self-auto shrink-0">
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-600">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  aria-label="Ordenar alunos"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="nameAsc">Nome (A–Z)</option>
                  <option value="nameDesc">Nome (Z–A)</option>
                  <option value="diaryNumber">Número do diário</option>
                  <option value="enrolledDesc">Matrícula recente</option>
                  <option value="pendingFirst">Mais pendentes</option>
                </select>
              </label>

              <div className="inline-flex items-center rounded-lg bg-slate-200/80 p-1">
                <button
                  type="button"
                  onClick={() => setWorkspaceView('ledger')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                    workspaceView === 'ledger'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutList className="w-3.5 h-3.5" />
                  <span>Ficha</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceView('spreadsheet')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                    workspaceView === 'spreadsheet'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Planilha</span>
                </button>
              </div>
            </div>
          </div>

          {/* Empty States vs Populated Workspace */}
          {loadError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-white px-6 py-14 text-center max-w-xl mx-auto"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                Não foi possível carregar os dados salvos
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{loadError}</p>
              <p className="mt-2 text-xs text-slate-500">
                Por segurança, o salvamento está bloqueado para impedir que seus registros salvos
                sejam substituídos por uma base vazia.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadFromStorage()}
                  className="inline-flex items-center gap-2 rounded-lg theme-accent-btn px-4 py-2.5 text-sm font-medium cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Tentar novamente</span>
                </button>
                {pendingInvalidYear && invalidYearCancelled && (
                  <button
                    type="button"
                    onClick={handleExportInvalidYearBackup}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Exportar backup dos dados salvos</span>
                  </button>
                )}
              </div>
            </div>
          ) : !dbReady ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Carregando registros...
            </div>
          ) : classesForYear.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
              <h2 className="text-base font-semibold text-slate-900">
                Ano letivo {selectedYear} pronto para iniciar
              </h2>
              <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-500 leading-relaxed">
                Crie suas turmas de {selectedYear} (ex.: 601 Manhã, 604 Tarde) para começar o
                controle documental. Cada ano comporta até{' '}
                {MAX_STUDENTS_PER_YEAR.toLocaleString('pt-BR')} alunos.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {previousYearClasses.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyPreviousYearClasses}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Copy className="w-4 h-4 text-blue-700" />
                    <span>Copiar turmas de {selectedYear - 1}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingClass(null);
                    setClassModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Criar primeira turma</span>
                </button>
              </div>
            </div>
          ) : filteredRoster.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
              <h2 className="text-base font-semibold text-slate-900">
                {rosterInScope.length === 0
                  ? `Nenhum aluno cadastrado em ${selectedClass ? selectedClass.name : selectedYear}`
                  : 'Nenhum aluno encontrado com este filtro'}
              </h2>
              <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-500">
                {rosterInScope.length === 0
                  ? 'Cadastre um estudante individualmente ou cole uma lista completa no cadastro em lote.'
                  : 'Limpe a busca ou alterne o filtro para "Todos".'}
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                {rosterInScope.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setDebouncedSearch('');
                      setFilterMode('all');
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenNewStudent}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Cadastrar aluno</span>
                </button>
              </div>
            </div>
          ) : workspaceView === 'spreadsheet' ? (
            <div>
              <SpreadsheetView
                rosterItems={paginatedRoster}
                classMap={classMap}
                showClassColumn={selectedClassId === 'all'}
                onToggleDocument={handleToggleDocument}
                onToggleStatus={handleToggleStatus}
                onConfirmTransferStatus={handleConfirmTransferStatus}
                onUpdatePartialProgressionSubjects={handleUpdatePartialProgressionSubjects}
                onUpdateTransferDestination={handleUpdateTransferDestination}
                onSelectRosterItem={handleSelectFromSpreadsheet}
              />
              {filteredRoster.length > pageSize && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-white overflow-hidden">
                  {paginationBar}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Student List Column */}
              <div className="lg:col-span-6 xl:col-span-6 rounded-xl border theme-surface overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-200 theme-surface-muted px-4 py-3">
                  <span className="text-xs font-semibold text-slate-700">
                    Listagem ({filteredRoster.length})
                  </span>
                  <span className="text-xs text-slate-500">
                    Numeração do diário ativa após 15/02
                  </span>
                </div>

                <ul className="divide-y divide-slate-200">
                  {paginatedRoster.map((item) => {
                    const student = item.student;
                    const isSelected = item.key === selectedRosterKey;
                    const cls = classMap.get(item.classId);
                    const progress = getDocumentProgress(student);
                    const afterMay = requiresBoletimAnterior(student.enrolledAt);
                    const initials = getStudentInitials(student.name);
                    const customNameColor =
                      !item.isCut && student.nameColor ? student.nameColor : undefined;

                    const occurrences: string[] = [];
                    if (student.status.suportePedagogico.active) {
                      occurrences.push('Suporte Pedagógico');
                    }
                    if (student.status.progressaoParcial.active) {
                      occurrences.push(
                        student.status.progressaoParcial.subjects
                          ? `Prog. Parcial · ${student.status.progressaoParcial.subjects}`
                          : 'Progressão Parcial'
                      );
                    }
                    if (student.status.transferido.active) {
                      occurrences.push(
                        student.status.transferido.destination
                          ? `Transf. escola · ${student.status.transferido.destination}`
                          : 'Transferido (escola)'
                      );
                    }
                    if (student.status.deixouDeFrequentar.active) {
                      occurrences.push('Deixou de Frequentar');
                    }

                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRosterKey(item.key);
                            setMobileDetailOpen(true);
                          }}
                          className={`w-full px-4 py-3.5 text-left cursor-pointer flex items-center justify-between gap-3.5 ${
                            isSelected
                              ? 'theme-accent-soft'
                              : item.isCut
                                ? 'bg-slate-50/70 hover:bg-slate-100/70'
                                : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold tracking-tight ${
                                item.isCut
                                  ? 'bg-slate-200 text-slate-500'
                                  : isSelected
                                    ? 'text-white'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                              style={
                                !item.isCut && isSelected
                                  ? { backgroundColor: customNameColor || 'var(--app-accent)' }
                                  : !item.isCut && customNameColor
                                    ? {
                                        backgroundColor: `${customNameColor}1a`,
                                        color: customNameColor,
                                      }
                                    : undefined
                              }
                            >
                              {item.diaryNumber !== null ? (
                                <span className="font-mono tabular-nums">{item.diaryNumber}</span>
                              ) : (
                                initials
                              )}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-sm font-semibold truncate ${
                                  item.isCut
                                    ? 'line-through text-slate-500'
                                    : 'text-slate-900'
                                }`}
                                style={customNameColor ? { color: customNameColor } : undefined}
                              >
                                {item.diaryNumber !== null ? `${item.diaryNumber} - ` : ''}
                                {student.name}
                              </div>

                              {item.isCut ? (
                                <div className="mt-0.5 text-xs text-red-700 truncate">
                                  Cortado da turma em{' '}
                                  <span className="font-mono tabular-nums font-medium">
                                    {formatDateBR(item.cutAt)}
                                  </span>
                                  {item.movedToClassName ? ` · Foi para ${item.movedToClassName}` : ''}
                                </div>
                              ) : (
                                <>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                                    {selectedClassId === 'all' && cls && (
                                      <>
                                        <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                                          {cls.color && (
                                            <span
                                              className="h-2 w-2 rounded-full shrink-0"
                                              style={{ backgroundColor: cls.color }}
                                            />
                                          )}
                                          <span>{cls.name}</span>
                                        </span>
                                        <span aria-hidden="true" className="text-slate-300">
                                          ·
                                        </span>
                                      </>
                                    )}
                                    <span>
                                      Matrícula{' '}
                                      <span className="font-mono tabular-nums text-slate-700">
                                        {formatDateBR(student.enrolledAt)}
                                      </span>
                                    </span>
                                    {item.transferredFromClassName && (
                                      <>
                                        <span aria-hidden="true" className="text-slate-300">
                                          ·
                                        </span>
                                        <span className="text-blue-700 font-medium">
                                          Incluído em {formatDateBR(item.joinedAt)}
                                        </span>
                                      </>
                                    )}
                                    {afterMay && (
                                      <>
                                        <span aria-hidden="true" className="text-slate-300">
                                          ·
                                        </span>
                                        <span className="text-amber-800 font-medium">
                                          Boletim escolar
                                        </span>
                                      </>
                                    )}
                                  </div>

                                  {occurrences.length > 0 && (
                                    <div className="mt-0.5 text-xs text-slate-600 truncate">
                                      {occurrences.join(' · ')}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          {!item.isCut && (
                            <div className="text-right shrink-0 w-16">
                              <div
                                className={`text-xs font-mono tabular-nums font-semibold ${
                                  progress.isComplete ? 'text-emerald-700' : 'text-slate-800'
                                }`}
                              >
                                {progress.delivered}/{progress.total}
                              </div>
                              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    progress.isComplete ? 'bg-emerald-600' : 'bg-blue-700'
                                  }`}
                                  style={{ width: `${progress.percent}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {paginationBar}
              </div>

              {/* Desktop Detail Sheet Column */}
              <div className="hidden lg:block lg:col-span-6 xl:col-span-6 sticky top-20">
                <StudentDetailPanel
                  rosterItem={selectedRosterItem}
                  schoolClass={
                    selectedRosterItem ? classMap.get(selectedRosterItem.classId) : undefined
                  }
                  canTransferClass={classesForYear.length >= 2}
                  onToggleDocument={handleToggleDocument}
                  onToggleStatus={handleToggleStatus}
                  onConfirmTransferStatus={handleConfirmTransferStatus}
                  onUpdatePartialProgressionSubjects={handleUpdatePartialProgressionSubjects}
                  onUpdateTransferDestination={handleUpdateTransferDestination}
                  onChangeStudentColor={handleChangeStudentColor}
                  onOpenTransferClass={handleOpenTransferClassCallback}
                  onEditStudent={handleEditStudentCallback}
                  onDeleteStudent={handleDeleteStudent}
                  pendingDeleteStudentId={
                    pendingDelete?.kind === 'student' ? pendingDelete.id : null
                  }
                />
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Detail Sheet Drawer */}
      {mobileDetailOpen && selectedRosterItem && workspaceView === 'ledger' && (
        <div className="fixed inset-0 z-40 lg:hidden flex items-end sm:items-center justify-center bg-slate-950/45 p-0 sm:p-4 no-print">
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-xl bg-white shadow-xl">
            <StudentDetailPanel
              rosterItem={selectedRosterItem}
              schoolClass={classMap.get(selectedRosterItem.classId)}
              canTransferClass={classesForYear.length >= 2}
              onToggleDocument={handleToggleDocument}
              onToggleStatus={handleToggleStatus}
              onConfirmTransferStatus={handleConfirmTransferStatus}
              onUpdatePartialProgressionSubjects={handleUpdatePartialProgressionSubjects}
              onUpdateTransferDestination={handleUpdateTransferDestination}
              onChangeStudentColor={handleChangeStudentColor}
              onOpenTransferClass={handleOpenTransferClassCallback}
              onEditStudent={handleEditStudentCallback}
              onDeleteStudent={handleDeleteStudent}
              pendingDeleteStudentId={
                pendingDelete?.kind === 'student' ? pendingDelete.id : null
              }
              onCloseMobile={() => setMobileDetailOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Invalid school year found on load: ask before remapping to 2027 */}
      {pendingInvalidYear && !invalidYearCancelled && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="Ano letivo inválido encontrado"
        >
          <div className="w-full max-w-lg rounded-xl border border-amber-300 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">
              Ano letivo inválido encontrado
            </h2>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">
              Ano inválido no arquivo. Anos aceitos: 2027 a 2040. (Encontrado:{' '}
              {pendingInvalidYear.info.found.join(', ')})
            </p>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Foram encontrados{' '}
              {pendingInvalidYear.info.classCount + pendingInvalidYear.info.studentCount}{' '}
              registro(s) com ano fora do intervalo. Quer abrir mesmo assim? Os registros com
              ano inválido serão mostrados no ano 2027. Nada foi apagado nem alterado até agora.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCancelInvalidYear}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmInvalidYear}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 cursor-pointer"
              >
                Abrir mesmo assim (mostrar em 2027)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backup confirmation before deleting: backup was downloaded on the
          1st click; deletion only happens on "Confirmar exclusão" below. */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="Confirmar exclusão"
        >
          <div className="w-full max-w-lg rounded-xl border border-red-300 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">Backup baixado?</h2>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">
              Backup baixado? Clique em Confirmar exclusão para apagar.
            </p>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">
              <strong>{pendingDelete.label}</strong> — {pendingDelete.detail}
            </p>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              Arquivo de backup: {pendingDelete.backupFile}. Confira na pasta Downloads antes
              de confirmar. O navegador não deixa o aplicativo confirmar sozinho se o download
              terminou — por isso a exclusão só acontece depois deste segundo clique.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCancelPendingDelete}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 cursor-pointer"
              >
                Confirmar exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <StudentModal
        open={studentModalOpen}
        schoolYear={selectedYear}
        classesForYear={classesForYear}
        existingStudentsInYear={studentsForYear}
        currentYearStudentCount={yearCount}
        defaultClassId={
          selectedClassId === 'all' ? (classesForYear[0]?.id ?? '') : selectedClassId
        }
        editingStudent={editingStudent}
        onClose={() => {
          setStudentModalOpen(false);
          setEditingStudent(null);
        }}
        onSaveSingle={handleSaveStudent}
        onSaveBulk={handleSaveBulkStudents}
      />

      <TransferClassModal
        open={Boolean(transferStudent)}
        student={transferStudent}
        classesForYear={classesForYear}
        existingStudentsInYear={studentsForYear}
        onClose={() => setTransferStudent(null)}
        onConfirmTransfer={handleConfirmClassTransfer}
      />

      <ClassModal
        open={classModalOpen}
        schoolYear={selectedYear}
        existingClassesInYear={classesForYear}
        editingClass={editingClass}
        onClose={() => {
          setClassModalOpen(false);
          setEditingClass(null);
        }}
        onSave={handleSaveClass}
      />

      <AppearanceModal
        open={appearanceModalOpen}
        appearance={currentAppearance}
        onChangeAppearance={handleUpdateAppearance}
        onClose={() => setAppearanceModalOpen(false)}
      />

      <ExportModal
        open={exportModalOpen}
        db={db}
        selectedYear={selectedYear}
        selectedClass={selectedClass}
        onClose={() => setExportModalOpen(false)}
        onImportBackup={(restored, warnings) => {
          commitDbUpdate(() => restored, { allowEmptyOverwrite: true });
          setSystemWarnings(warnings);
          setSelectedClassId('all');
        }}
        onClearYearStudents={(yr) => {
          commitDbUpdate(
            (prev) => ({
              ...prev,
              students: prev.students.filter((s) => s.schoolYear !== yr),
            }),
            { allowEmptyOverwrite: true }
          );
          setSelectedRosterKey(null);
        }}
      />

      {/* Pergunta de salvar antes de fechar o aplicativo. */}
      {closeSavePromptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="close-save-title"
        >
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl space-y-3">
            <h2 id="close-save-title" className="text-base font-semibold text-slate-900">
              Fechar o aplicativo?
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Ao fechar, todos os dados serão apagados deste computador. Recomendo salvar, você
              quer salvar?
            </p>
            {closeNotice && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                {closeNotice}
              </p>
            )}
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleCloseSaveYes}
                className="w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 cursor-pointer"
              >
                Sim, salvar e fechar
              </button>
              <button
                type="button"
                onClick={handleCloseSaveNo}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Não, fechar sem salvar
              </button>
              <button
                type="button"
                onClick={handleCloseCancel}
                className="w-full rounded-lg px-4 py-2 text-sm font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Cancelar (voltar ao aplicativo)
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

