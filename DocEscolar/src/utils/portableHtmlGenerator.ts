
import { SchoolDatabase } from '../types/school';

/**
 * Generates a 100% self-contained, ultra-lightweight, offline-ready Windows HTML app
 * (DocEscolar-Windows.html) optimized for low CPU and RAM usage on older computers
 * with up to 5,000 students/year across 2027–2040.
 *
 * Key optimizations:
 * - Static shell mounted once (search input never recreated on keystroke)
 * - Event delegation (single listener instead of hundreds of closures)
 * - O(1) indexed maps rebuilt only when data changes
 * - Debounced search (160ms) + debounced IndexedDB persistence (500ms + flush on unload)
 * - Zero heavy CSS effects (no backdrop-filter, no continuous animations)
 */
export function buildPortableHtml(currentDb: SchoolDatabase): string {
  // Always ship fresh portable HTML updates with clean classes/students (keeping user appearance)
  const cleanInitialDb: SchoolDatabase = {
    version: 5,
    appearance: currentDb.appearance,
    classes: [],
    students: [],
  };
  const safeJson = JSON.stringify(cleanInitialDb).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>DocEscolar — Controle de Documentação Escolar (2027–2040)</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  :root {
    --bg: #e8eef7;
    --surface: #f8fafd;
    --surface-muted: #eef3fa;
    --header-bg: #f3f7fc;
    --row-hover: #edf2fa;
    --seg-bg: #dce4f0;
    --sidebar: #0f172a;
    --sb-line: #1e293b;
    --border: #cbd6e6;
    --border-strong: #b6c4d8;
    --ink: #0f172a;
    --ink-2: #475569;
    --ink-3: #64748b;
    --blue: #1d4ed8;
    --blue-dark: #1e40af;
    --blue-soft: rgba(29, 78, 216, 0.11);
    --green: #15803d;
    --green-soft: #ecfdf5;
    --amber: #b45309;
    --amber-soft: #fffbeb;
    --red: #b91c1c;
    --red-soft: #fef2f2;
    --violet: #6d28d9;
    --violet-soft: #f5f3ff;
    --font: "Segoe UI", system-ui, -apple-system, sans-serif;
    --mono: "Consolas", ui-monospace, SFMono-Regular, monospace;
  }
  html, body {
    margin: 0;
    padding: 0;
    font-family: var(--font);
    background: var(--bg);
    color: var(--ink);
    font-size: 14px;
    line-height: 1.45;
  }
  button, input, select, textarea { font-family: inherit; font-size: inherit; }
  button { cursor: pointer; }
  .mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }
  .app { display: flex; min-height: 100vh; }

  /* Sidebar */
  .sidebar {
    width: 274px;
    flex-shrink: 0;
    background: var(--sidebar);
    color: #f1f5f9;
    display: flex;
    flex-direction: column;
    position: sticky;
    top: 0;
    height: 100vh;
    border-right: 1px solid var(--sb-line);
  }
  .sb-brand {
    height: 60px;
    padding: 0 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid var(--sb-line);
    font-size: 18px;
    font-weight: 700;
  }
  .sb-section { padding: 14px 16px; border-bottom: 1px solid var(--sb-line); }
  .sb-label-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    color: #94a3b8;
    margin-bottom: 8px;
  }
  .year-stepper { display: flex; align-items: center; gap: 6px; }
  .yr-nav {
    border: 1px solid #334155;
    background: #020617;
    color: #e2e8f0;
    width: 34px;
    height: 36px;
    border-radius: 8px;
    font-size: 15px;
    font-weight: 700;
  }
  .yr-nav:hover:not(:disabled) { background: #1e293b; }
  .yr-nav:disabled { opacity: .4; cursor: not-allowed; }
  .yr-select {
    flex: 1;
    height: 36px;
    border-radius: 8px;
    border: 1px solid #334155;
    background: #020617;
    color: #ffffff;
    text-align: center;
    font-family: var(--mono);
    font-weight: 700;
    font-size: 14px;
  }
  .cap-wrap { margin-top: 12px; }
  .cap-bar { height: 6px; border-radius: 999px; background: #1e293b; overflow: hidden; }
  .cap-fill { height: 100%; background: #38bdf8; border-radius: 999px; }
  .cap-fill.warn { background: #fbbf24; }
  .cap-fill.full { background: #ef4444; }

  .sb-nav { flex: 1; overflow-y: auto; padding: 12px; }
  .nav-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 8px 11px;
    border-radius: 8px;
    color: #cbd5e1;
    margin-bottom: 3px;
  }
  .nav-item:hover { background: rgba(255,255,255,0.06); color: #ffffff; }
  .nav-item.active { background: rgba(255,255,255,0.13); color: #ffffff; }
  .nav-main { border: 0; background: transparent; color: inherit; text-align: left; flex: 1; min-width: 0; padding: 0; }
  .nav-title { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nav-sub { font-size: 11px; color: #94a3b8; }
  .nav-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
  .nav-icon-btn { border: 0; background: transparent; color: #94a3b8; font-size: 11px; padding: 3px 5px; border-radius: 5px; }
  .nav-icon-btn:hover { background: #1e293b; color: #ffffff; }
  .nav-icon-btn.del:hover { color: #f87171; }
  .sb-small-btn { border: 0; background: transparent; color: #38bdf8; font-size: 12px; font-weight: 600; padding: 3px 6px; border-radius: 6px; }
  .sb-small-btn:hover { background: rgba(255,255,255,0.08); }
  .sb-footer { padding: 12px 14px; border-top: 1px solid var(--sb-line); }
  .sb-btn {
    width: 100%;
    padding: 9px 12px;
    border-radius: 8px;
    border: 1px solid #334155;
    background: #1e293b;
    color: #f1f5f9;
    font-weight: 600;
    font-size: 13px;
  }
  .sb-btn:hover { background: #334155; }

  /* Main */
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    height: 60px;
    background: var(--header-bg);
    border-bottom: 1px solid var(--border);
    padding: 0 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .breadcrumb { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .bc-muted { color: var(--ink-3); white-space: nowrap; }
  .bc-sep { color: var(--border-strong); }
  .bc-title { font-size: 16px; font-weight: 700; margin: 0; display: flex; align-items: center; gap: 7px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .top-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 8px 14px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    border: 1px solid transparent;
    white-space: nowrap;
  }
  .btn:disabled { opacity: .45; cursor: not-allowed; }
  .btn-primary { background: var(--blue); color: #ffffff; }
  .btn-primary:hover:not(:disabled) { background: var(--blue-dark); }
  .btn-secondary { background: var(--surface); color: var(--ink); border-color: var(--border-strong); }
  .btn-secondary:hover:not(:disabled) { background: var(--row-hover); }
  .btn-soft-blue { background: var(--blue-soft); color: var(--blue); border-color: var(--border); }
  .btn-soft-blue:hover:not(:disabled) { filter: brightness(0.95); }
  .btn-danger { background: var(--red); color: #ffffff; }
  .btn-sm { padding: 5px 10px; font-size: 12px; }

  .workspace {
    width: 100%;
    max-width: 1440px;
    margin: 0 auto;
    padding: 18px 24px 32px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  /* KPI Strip */
  .kpi-strip {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
  }
  .kpi { padding: 13px 14px; border-right: 1px solid var(--border); }
  .kpi:last-child { border-right: 0; }
  .kpi-label { font-size: 12px; color: var(--ink-3); font-weight: 500; }
  .kpi-val { margin-top: 4px; font-size: 20px; font-weight: 700; font-family: var(--mono); font-variant-numeric: tabular-nums; }
  .kpi-sub { font-size: 12px; color: #94a3b8; font-weight: 500; margin-left: 4px; }
  .text-green { color: var(--green); }
  .text-amber { color: var(--amber); }
  .text-blue { color: var(--blue); }
  .text-violet { color: var(--violet); }
  .text-red { color: var(--red); }

  /* Toolbar */
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
  .toolbar-left { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; flex: 1; min-width: 240px; }
  .search-input {
    width: 265px;
    max-width: 100%;
    padding: 8px 12px;
    border-radius: 8px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--ink);
  }
  .search-input:focus, .field-input:focus, .select-input:focus {
    outline: none;
    border-color: var(--blue);
  }
  .seg-group { display: inline-flex; flex-wrap: wrap; gap: 3px; background: var(--seg-bg); padding: 3px; border-radius: 8px; }
  .seg-btn { border: 0; background: transparent; color: var(--ink-2); padding: 6px 10px; border-radius: 6px; font-size: 12px; font-weight: 600; white-space: nowrap; }
  .seg-btn.active { background: var(--surface); color: var(--ink); }
  .select-input { padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border-strong); background: var(--surface); color: var(--ink); font-size: 12px; font-weight: 600; }

  /* Split Ledger */
  .split { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; align-items: start; }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
  .card-head {
    background: var(--surface-muted);
    border-bottom: 1px solid var(--border);
    padding: 11px 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink-2);
  }
  .student-row {
    width: 100%;
    border: 0;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
    padding: 12px 16px;
    text-align: left;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .student-row:last-child { border-bottom: 0; }
  .student-row:hover { background: var(--row-hover); }
  .student-row.active { background: var(--blue-soft); }
  .student-row.cut { background: var(--surface-muted); }
  .row-left { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1; }
  .avatar {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    background: var(--seg-bg);
    color: var(--ink-2);
    font-size: 12px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .student-row.active .avatar { background: var(--blue); color: #ffffff; }
  .student-row.cut .avatar { background: var(--seg-bg); color: var(--ink-3); }
  .row-name { font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cut-name { text-decoration: line-through; color: var(--ink-3) !important; }
  .row-meta { font-size: 12px; color: var(--ink-3); margin-top: 2px; }
  .row-occ { font-size: 12px; color: var(--ink-2); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .row-prog { width: 62px; text-align: right; flex-shrink: 0; }
  .mini-bar { height: 5px; border-radius: 999px; background: var(--seg-bg); margin-top: 5px; overflow: hidden; }
  .mini-fill { height: 100%; background: var(--blue); border-radius: 999px; }
  .mini-fill.done { background: var(--green); }

  .pager {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 16px;
    background: var(--surface-muted);
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--ink-2);
  }

  /* Detail Panel */
  .detail-sticky { position: sticky; top: 76px; }
  .detail-head { padding: 18px 20px; background: var(--surface-muted); border-bottom: 1px solid var(--border); }
  .detail-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .detail-avatar {
    width: 42px;
    height: 42px;
    border-radius: 10px;
    background: var(--blue);
    color: #ffffff;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .detail-name { margin: 0; font-size: 17px; font-weight: 700; color: var(--ink); }
  .detail-sec { padding: 16px 20px; border-bottom: 1px solid var(--border); }
  .sec-title { margin: 0; font-size: 14px; font-weight: 700; color: var(--ink); }
  .sec-sub { margin: 3px 0 12px; font-size: 12px; color: var(--ink-3); }

  .check-row {
    width: 100%;
    min-height: 48px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 14px;
    margin-bottom: 7px;
    border-radius: 9px;
    border: 1px solid var(--border);
    background: var(--surface);
    text-align: left;
  }
  .check-row:last-child { margin-bottom: 0; }
  .check-row:hover { border-color: var(--border-strong); background: var(--row-hover); }
  .check-row.done { border-color: #86efac; background: var(--green-soft); }
  .check-row.boletim { border-color: #fcd34d; background: var(--amber-soft); }
  .check-row.blue-on { border-color: #93c5fd; background: var(--blue-soft); }
  .check-row.red-on { border-color: #fca5a5; background: var(--red-soft); }

  .check-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .box {
    width: 20px;
    height: 20px;
    border-radius: 5px;
    border: 1.5px solid var(--border-strong);
    background: var(--surface);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    color: #ffffff;
    flex-shrink: 0;
  }
  .box.checked-green { background: var(--green); border-color: var(--green); }
  .box.checked-blue { background: var(--blue); border-color: var(--blue); }
  .box.checked-violet { background: var(--violet); border-color: var(--violet); }
  .box.checked-amber { background: var(--amber); border-color: var(--amber); }
  .box.checked-red { background: var(--red); border-color: var(--red); }
  .check-title { font-weight: 600; color: var(--ink); }
  .check-hint { font-size: 12px; color: var(--ink-3); }
  .check-right { text-align: right; flex-shrink: 0; }
  .check-status { font-size: 12px; font-weight: 600; }
  .check-time { font-size: 11px; color: var(--ink-2); }

  .prog-box { border: 1px solid var(--border); border-radius: 9px; margin-bottom: 7px; overflow: hidden; background: var(--surface); }
  .prog-box.active { border-color: #c4b5fd; background: var(--violet-soft); }
  .prog-box .check-row { border: 0; margin: 0; border-radius: 0; background: transparent; }
  .prog-subj-form { padding: 11px 14px; border-top: 1px solid #ddd6fe; background: var(--surface); }

  .transfer-box { border: 1px solid var(--border); border-radius: 9px; margin-bottom: 7px; overflow: hidden; background: var(--surface); }
  .transfer-box.active { border-color: #fcd34d; background: var(--amber-soft); }
  .transfer-box .check-row { border: 0; margin: 0; border-radius: 0; background: transparent; }
  .transfer-dest-form { padding: 11px 14px; border-top: 1px solid #fde68a; background: var(--surface); }
  .dest-row { display: flex; gap: 8px; margin-top: 6px; }
  .field-input { width: 100%; padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border-strong); background: var(--surface); color: var(--ink); }

  .history-wrap { padding: 14px 20px; background: var(--surface-muted); }
  .history-list { list-style: none; margin: 8px 0 0; padding: 0; max-height: 140px; overflow-y: auto; }
  .history-item { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; padding: 5px 0; border-bottom: 1px solid var(--border); }
  .history-item:last-child { border-bottom: 0; }

  /* Spreadsheet Table */
  .sheet-wrap { overflow-x: auto; }
  table.sheet { width: 100%; border-collapse: collapse; font-size: 12px; }
  table.sheet th, table.sheet td { border-bottom: 1px solid var(--border); border-right: 1px solid var(--border); padding: 8px 7px; text-align: center; }
  table.sheet th { background: var(--surface-muted); font-weight: 700; color: var(--ink-2); white-space: nowrap; }
  table.sheet td.name-col, table.sheet th.name-col { text-align: left; position: sticky; left: 0; background: var(--surface); min-width: 215px; z-index: 2; }
  table.sheet th.name-col { background: var(--surface-muted); z-index: 3; }
  table.sheet tr.cut-row td { background: var(--surface-muted); color: var(--ink-3); }
  table.sheet td.amber-col, table.sheet th.amber-col { background: var(--amber-soft); color: var(--amber); }
  .cell-btn { border: 0; background: transparent; display: inline-flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px 5px; border-radius: 6px; }
  .cell-btn:hover { background: var(--row-hover); }
  .cell-ts { font-size: 10px; color: var(--ink-3); white-space: nowrap; }

  /* Color Swatches & Theme Picker */
  .color-dot { display: inline-block; width: 9px; height: 9px; border-radius: 999px; flex-shrink: 0; }
  .swatch-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .swatch {
    width: 22px;
    height: 22px;
    border-radius: 999px;
    border: 2px solid transparent;
    box-shadow: inset 0 0 0 1px rgba(15,23,42,0.18);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 700;
    color: #ffffff;
    padding: 0;
  }
  .swatch.active { border-color: var(--ink); transform: scale(1.08); }
  .theme-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px; }
  .theme-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px;
    border-radius: 10px;
    border: 1.5px solid var(--border);
    background: var(--surface);
    text-align: left;
    color: var(--ink);
  }
  .theme-card.active { border-color: var(--blue); box-shadow: 0 0 0 2px var(--blue-soft); }
  .theme-preview { width: 34px; height: 34px; border-radius: 7px; overflow: hidden; display: flex; border: 1px solid var(--border-strong); flex-shrink: 0; }

  /* Modal */
  .modal-backdrop { position: fixed; inset: 0; z-index: 50; background: rgba(2,6,23,0.52); display: flex; align-items: center; justify-content: center; padding: 16px; }
  .modal { width: 100%; max-width: 520px; max-height: 92vh; overflow-y: auto; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 22px; box-shadow: 0 12px 32px rgba(2,6,23,0.25); color: var(--ink); }
  .modal-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
  .modal-title { margin: 0; font-size: 17px; font-weight: 700; color: var(--ink); }
  .field { margin-bottom: 14px; }
  .field label { display: block; font-size: 13px; font-weight: 600; color: var(--ink-2); margin-bottom: 5px; }
  .field-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .dropzone { border: 2px dashed var(--border-strong); border-radius: 10px; padding: 16px; text-align: center; background: var(--surface-muted); cursor: pointer; margin-bottom: 12px; }
  .dropzone:hover { border-color: var(--blue); background: var(--blue-soft); }
  .dropzone strong { display: block; font-size: 13px; color: var(--ink); }
  .dropzone span { display: block; font-size: 11px; color: var(--ink-3); margin-top: 4px; }
  .notice { padding: 9px 12px; border-radius: 8px; font-size: 12px; border: 1px solid var(--border); background: var(--surface-muted); color: var(--ink-2); margin-bottom: 12px; }
  .notice.amber { border-color: #fde68a; background: var(--amber-soft); color: var(--amber); }
  .notice.blue { border-color: #93c5fd; background: var(--blue-soft); color: var(--blue); }
  .notice.green { border-color: #86efac; background: var(--green-soft); color: var(--green); }
  .notice.red { border-color: #fca5a5; background: var(--red-soft); color: var(--red); }
  .modal-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
  .export-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 14px 0; }
  .export-card { border: 1px solid var(--border); border-radius: 10px; background: var(--surface); padding: 12px; text-align: left; }
  .export-card:hover { border-color: var(--blue); background: var(--blue-soft); }
  .export-card strong { display: block; font-size: 13px; color: var(--ink); }
  .export-card span { display: block; font-size: 12px; color: var(--ink-3); margin-top: 3px; }
  .empty-box { padding: 46px 24px; text-align: center; }

  html[data-dark="true"] .check-row.done { background: rgba(21, 128, 61, 0.2); border-color: rgba(34, 197, 94, 0.35); }
  html[data-dark="true"] .prog-box.active { background: rgba(109, 40, 217, 0.2); border-color: rgba(167, 139, 250, 0.45); }
  html[data-dark="true"] .check-row.boletim, html[data-dark="true"] .transfer-box.active, html[data-dark="true"] table.sheet td.amber-col, html[data-dark="true"] table.sheet th.amber-col { background: rgba(180, 83, 9, 0.2); border-color: rgba(245, 158, 11, 0.4); }
  html[data-dark="true"] .check-row.red-on { background: rgba(185, 28, 28, 0.22); border-color: rgba(248, 113, 113, 0.4); }
  html[data-dark="true"] .text-green { color: #86efac; }
  html[data-dark="true"] .text-amber { color: #fcd34d; }
  html[data-dark="true"] .text-red { color: #fca5a5; }
  html[data-dark="true"] .text-blue { color: #93c5fd; }
  html[data-dark="true"] .text-violet { color: #c4b5fd; }

  @media (max-width: 1100px) {
    .split { grid-template-columns: 1fr; }
    .detail-sticky { position: static; }
    .kpi-strip { grid-template-columns: repeat(3, 1fr); }
    .kpi { border-bottom: 1px solid var(--border); }
  }
  @media (max-width: 820px) {
    .app { flex-direction: column; }
    .sidebar { position: static; width: 100%; height: auto; }
    .kpi-strip { grid-template-columns: repeat(2, 1fr); }
    .export-grid, .field-grid { grid-template-columns: 1fr; }
  }
  @media print {
    .no-print, .sidebar, .topbar { display: none !important; }
    body { background: #ffffff; }
    .workspace { padding: 0; max-width: none; }
    .card { border: 1px solid #cbd5e1; }
  }
</style>
</head>
<body>
<div id="app-shell"></div>

<script>
(function () {
  var SCHOOL_YEARS = [2027,2028,2029,2030,2031,2032,2033,2034,2035,2036,2037,2038,2039,2040];
  var MAX_STUDENTS_PER_YEAR = 5000;
  var CURRENT_DB_VERSION = 5;
  var STORAGE_KEY = "docescolar_portable_v5";
  var LEGACY_STORAGE_KEYS = ["docescolar_portable_v4", "docescolar_portable_v3", "docescolar_portable_v2", "docescolar_portable_v1"];
  var IDB_NAME = "DocEscolarPortableDB_v5";
  var IDB_STORE = "database";
  var MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024;
  var MAX_IMPORT_ROWS = 10000;
  var MAX_EXTRACTED_NAMES = 5000;

  var BASE_DOCS = [
    { key: "protocoloTransferencia", label: "Protocolo de transferência", shortLabel: "Protocolo" },
    { key: "certidaoNascimento", label: "Certidão de Nascimento", shortLabel: "Certidão" },
    { key: "rg", label: "RG", shortLabel: "RG" },
    { key: "cpf", label: "CPF", shortLabel: "CPF" },
    { key: "comprovanteResidencia", label: "Comprovante de residência", shortLabel: "Comprovante" },
    { key: "foto", label: "Foto 3x4", shortLabel: "Foto (Opc.)", optional: true },
    { key: "historicoEscolar", label: "Histórico Escolar", shortLabel: "Histórico" }
  ];
  var BOLETIM_DOC = { key: "boletimAnterior", label: "Boletim escolar", shortLabel: "Boletim", afterMayOnly: true };
  var ALL_DOCS = [BASE_DOCS[0], BOLETIM_DOC].concat(BASE_DOCS.slice(1));
  var STATUS_LABELS = {
    suportePedagogico: "Aluno que Necessita de Suporte Pedagógico",
    progressaoParcial: "Progressão Parcial",
    transferido: "Transferido (outra escola)",
    deixouDeFrequentar: "Deixou de Frequentar"
  };

  var THEMES = [
    { id: "secretaria", name: "Azul Secretaria", desc: "Fundo azul-ardósia suave", dark: false, accent: "#1d4ed8", bg: "#e8eef7", surface: "#f8fafd", muted: "#eef3fa", header: "#f3f7fc", hover: "#edf2fa", seg: "#dce4f0", sidebar: "#0f172a", sbLine: "#1e293b", border: "#cbd6e6", borderS: "#b6c4d8", ink: "#0f172a", ink2: "#475569", ink3: "#64748b" },
    { id: "escolaVerde", name: "Verde Escola", desc: "Tons verdes suaves", dark: false, accent: "#15803d", bg: "#e5efe9", surface: "#f6faf7", muted: "#eaf3ee", header: "#eff6f2", hover: "#e4f0e9", seg: "#d4e5db", sidebar: "#0f2922", sbLine: "#1a3f35", border: "#c4d8cc", borderS: "#aec8b8", ink: "#0f241c", ink2: "#425e52", ink3: "#5c7a6c" },
    { id: "papelQuente", name: "Papel Quente", desc: "Fundo creme confortável", dark: false, accent: "#b45309", bg: "#efe9dc", surface: "#faf7f0", muted: "#f2ece0", header: "#f6f1e6", hover: "#ebe3d3", seg: "#dfd6c4", sidebar: "#231f1b", sbLine: "#38322c", border: "#d7cdb9", borderS: "#c5b9a2", ink: "#231f1b", ink2: "#5f564c", ink3: "#786e62" },
    { id: "indigo", name: "Índigo Suave", desc: "Fundo lavanda elegante", dark: false, accent: "#4338ca", bg: "#e9ebf8", surface: "#f8f8fe", muted: "#eff0fb", header: "#f3f4fc", hover: "#e7e9f8", seg: "#d7dbf0", sidebar: "#17153b", sbLine: "#28255a", border: "#cdd0e8", borderS: "#b8bddc", ink: "#161533", ink2: "#4c4c70", ink3: "#68688c" },
    { id: "escuro", name: "Modo Escuro", desc: "Tela escura sem brilho", dark: true, accent: "#3b82f6", bg: "#0b1120", surface: "#141d2f", muted: "#1b273d", header: "#111a2b", hover: "#202e47", seg: "#23324a", sidebar: "#070c17", sbLine: "#1e293b", border: "#27364f", borderS: "#334666", ink: "#f1f5f9", ink2: "#cbd5e1", ink3: "#94a3b8" }
  ];
  var ACCENT_SWATCHES = ["#1d4ed8","#15803d","#4338ca","#7c3aed","#0f766e","#b45309","#be123c","#334155"];
  var ENTITY_COLORS = [
    { label: "Padrão", hex: "" }, { label: "Azul", hex: "#1d4ed8" }, { label: "Verde", hex: "#15803d" },
    { label: "Roxo", hex: "#7c3aed" }, { label: "Laranja", hex: "#c2410c" }, { label: "Vermelho", hex: "#b91c1c" },
    { label: "Turquesa", hex: "#0f766e" }, { label: "Rosa", hex: "#be185d" }, { label: "Dourado", hex: "#a16207" }
  ];

  var INITIAL_DATA = ${safeJson};

  var state = {
    db: INITIAL_DATA,
    dbReady: false,
    loadError: null,
    saveStatus: "idle",
    lastSavedAt: null,
    saveError: null,
    systemWarnings: [],
    year: 2027,
    classId: "all",
    rosterKey: null,
    search: "",
    filter: "all",
    sort: "nameAsc",
    view: "ledger",
    pageSize: 25,
    page: 1,
    modal: null,
    editingClassId: null,
    classColorDraft: "",
    classFormError: "",
    editingStudentId: null,
    studentColorDraft: "",
    transferClassStudentId: null,
    transferClassError: "",
    studentModalTab: "single",
    studentImportText: "",
    studentImportMeta: null,
    studentImportLoading: false,
    studentImportError: "",
    progSubjectsStudentId: null,
    transferDestStudentId: null,
    transferDestActivatePending: false,
    transferDestModalError: "",
    pendingTransferStudentId: null,
    pendingTransferDest: "",
    pendingTransferError: "",
    confirmDeleteStudentId: null,
    confirmDeleteClassId: null,
    // Two-step delete: 1st click only downloads the backup; the record is
    // deleted only on "Confirmar exclusão" in the modal below.
    pendingDelete: null,
    // Invalid year found on load: raw data kept untouched until the user
    // explicitly confirms the remap to 2027.
    pendingInvalidYear: null,
    invalidYearCancelled: false,
    exportScope: "year",
    exportNotice: null,
    pendingRestore: null,
    confirmClearYear: false,
    appNotice: null
  };

  // Cached O(1) indexes to keep CPU/RAM low even at 5,000 students/year
  var idx = {
    classMap: Object.create(null),
    studentMap: Object.create(null),
    classesByYear: Object.create(null),
    studentsByYear: Object.create(null),
    classCountsByYear: Object.create(null)
  };
  var cachedIDB = null;
  var searchTimer = null;
  var saveQueue = Promise.resolve();
  var lastRosterInScope = [];

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function uid(prefix) {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return prefix + "_" + crypto.randomUUID();
    }
    var rand = "";
    for (var i = 0; i < 4; i++) rand += Math.random().toString(36).slice(2, 10);
    return prefix + "_" + Date.now().toString(36) + "_" + rand;
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function fmtTimeHM(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function normalizeEntityKey(raw) {
    return String(raw || "")
      .normalize("NFD")
      .replace(/[\\u0300-\\u036f]/g, "")
      .toLowerCase()
      .replace(/\\s+/g, " ")
      .trim();
  }

  function isValidIsoDate(val) {
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(val || ""))) return false;
    var p = String(val).split("-").map(Number);
    var dt = new Date(p[0], p[1] - 1, p[2]);
    return dt.getFullYear() === p[0] && dt.getMonth() === p[1] - 1 && dt.getDate() === p[2];
  }

  function validateTransferDate(transferDate, joinedAt, enrolledAt, yr) {
    if (!isValidIsoDate(transferDate)) return "Informe uma data de transferência válida.";
    var yStart = yr + "-01-01", yEnd = yr + "-12-31";
    if (transferDate < yStart || transferDate > yEnd) return "A data da transferência deve estar dentro do ano letivo " + yr + ".";
    var minDate = joinedAt && enrolledAt ? (joinedAt > enrolledAt ? joinedAt : enrolledAt) : (joinedAt || enrolledAt);
    if (minDate && transferDate < minDate) return "A data da transferência não pode ser anterior à entrada/matrícula (" + fmtDateBR(minDate) + ").";
    var td = todayISO();
    if (td >= yStart && transferDate > td) return "A data da transferência não pode ser no futuro (" + fmtDateBR(td) + ").";
    return null;
  }

  function defaultDateForYear(yr) {
    var now = new Date();
    if (now.getFullYear() === yr) return todayISO();
    return yr + "-02-01";
  }

  function requiresBoletim(enrolledAt) {
    if (!enrolledAt) return false;
    var p = String(enrolledAt).split("-");
    return p.length >= 2 && Number(p[1]) >= 5;
  }

  function applicableDocs(s) {
    return requiresBoletim(s.enrolledAt) ? ALL_DOCS : BASE_DOCS;
  }

  // Foto 3x4 is OPTIONAL and never creates a pending status
  function getProgress(s) {
    var docs = applicableDocs(s);
    var reqTotal = 0, reqDel = 0;
    for (var i = 0; i < docs.length; i++) {
      if (docs[i].optional) continue;
      reqTotal++;
      if (s.documents[docs[i].key] && s.documents[docs[i].key].delivered) reqDel++;
    }
    return {
      delivered: reqDel,
      total: reqTotal,
      pending: reqTotal - reqDel,
      percent: reqTotal ? Math.round((reqDel / reqTotal) * 100) : 100,
      isComplete: reqDel === reqTotal
    };
  }

  function getInitials(name) {
    var p = String(name || "").trim().split(/\\s+/).filter(Boolean);
    if (!p.length) return "AL";
    if (p.length === 1) return p[0].slice(0, 2).toUpperCase();
    return (p[0][0] + p[p.length - 1][0]).toUpperCase();
  }

  function fmtDateBR(d) {
    if (!d) return "—";
    var p = String(d).split("-");
    return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : d;
  }

  function fmtDateTimeBR(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function fmtShortDT(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function emptyDocs() {
    return {
      protocoloTransferencia: { delivered: false, deliveredAt: null },
      boletimAnterior: { delivered: false, deliveredAt: null },
      certidaoNascimento: { delivered: false, deliveredAt: null },
      rg: { delivered: false, deliveredAt: null },
      cpf: { delivered: false, deliveredAt: null },
      comprovanteResidencia: { delivered: false, deliveredAt: null },
      foto: { delivered: false, deliveredAt: null },
      historicoEscolar: { delivered: false, deliveredAt: null }
    };
  }

  function sanitizeName(raw) {
    return String(raw || "")
      .trim()
      .replace(/^(?:[\\u2022\\u00B7\\u25AA\\u25E6\\u25CF*\\-\\u2013\\u2014]+\\s*)+/g, "")
      .replace(/^\\d+\\s*[-.)\\u2013\\u2014]\\s+/, "")
      .replace(/^(?:[\\u2022\\u00B7\\u25AA\\u25E6\\u25CF*\\-\\u2013\\u2014]+\\s*)+/g, "")
      .replace(/\\s+/g, " ")
      .trim();
  }

  function cmpNames(a, b) {
    var ca = String(a || "").trim().replace(/^[^A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u00FF0-9]+/, "");
    var cb = String(b || "").trim().replace(/^[^A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u00FF0-9]+/, "");
    return ca.localeCompare(cb, "pt-BR", { sensitivity: "base" });
  }

  function validHex(v) {
    return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : "";
  }

  function getThemeObj(id) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return THEMES[0];
  }

  function darkenHex(hex, amt) {
    var c = (validHex(hex) || "#1d4ed8").slice(1);
    var r = Math.max(0, Math.round(parseInt(c.slice(0, 2), 16) * (1 - amt)));
    var g = Math.max(0, Math.round(parseInt(c.slice(2, 4), 16) * (1 - amt)));
    var b = Math.max(0, Math.round(parseInt(c.slice(4, 6), 16) * (1 - amt)));
    return "#" + [r, g, b].map(function (v) { return v.toString(16).padStart(2, "0"); }).join("");
  }

  function hexAlpha(hex, a) {
    var c = (validHex(hex) || "#1d4ed8").slice(1);
    return "rgba(" + parseInt(c.slice(0, 2), 16) + "," + parseInt(c.slice(2, 4), 16) + "," + parseInt(c.slice(4, 6), 16) + "," + a + ")";
  }

  function applyTheme() {
    var app = (state.db && state.db.appearance) || { themePreset: "secretaria", accentColor: "#1d4ed8" };
    var t = getThemeObj(app.themePreset);
    var acc = validHex(app.accentColor) || t.accent;
    var root = document.documentElement;
    root.setAttribute("data-dark", t.dark ? "true" : "false");
    root.style.setProperty("--bg", t.bg);
    root.style.setProperty("--surface", t.surface);
    root.style.setProperty("--surface-muted", t.muted);
    root.style.setProperty("--header-bg", t.header);
    root.style.setProperty("--row-hover", t.hover);
    root.style.setProperty("--seg-bg", t.seg);
    root.style.setProperty("--sidebar", t.sidebar);
    root.style.setProperty("--sb-line", t.sbLine);
    root.style.setProperty("--border", t.border);
    root.style.setProperty("--border-strong", t.borderS);
    root.style.setProperty("--ink", t.ink);
    root.style.setProperty("--ink-2", t.ink2);
    root.style.setProperty("--ink-3", t.ink3);
    root.style.setProperty("--blue", acc);
    root.style.setProperty("--blue-dark", darkenHex(acc, 0.14));
    root.style.setProperty("--blue-soft", hexAlpha(acc, t.dark ? 0.22 : 0.11));
  }

  function parseDiaryNum(v) {
    var n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
  }

  function normalizeDbWithWarnings(raw) {
    var warnings = [];
    if (!raw || !Array.isArray(raw.classes) || !Array.isArray(raw.students)) {
      return {
        db: { version: CURRENT_DB_VERSION, appearance: { themePreset: "secretaria", accentColor: "#1d4ed8" }, classes: [], students: [], savedAt: undefined },
        warnings: warnings
      };
    }
    var rawApp = raw.appearance || {};
    var themeObj = getThemeObj(rawApp.themePreset);
    var appearance = {
      themePreset: themeObj.id,
      accentColor: validHex(rawApp.accentColor) || themeObj.accent
    };
    var outOfRangeYears = 0;
    var classIdSet = Object.create(null);
    var classes = raw.classes.map(function (c) {
      var yr = Number(c.schoolYear);
      if (SCHOOL_YEARS.indexOf(yr) === -1) { outOfRangeYears++; yr = 2027; }
      var nextNum = parseDiaryNum(c.nextDiaryNumber);
      var cid = String(c.id);
      classIdSet[cid] = true;
      return {
        id: cid,
        name: String(c.name || "Turma"),
        shift: c.shift || "Manhã",
        schoolYear: yr,
        color: validHex(c.color) || undefined,
        createdAt: c.createdAt || new Date().toISOString(),
        nextDiaryNumber: nextNum || undefined
      };
    });
    var orphanCount = 0;
    var students = raw.students.map(function (s) {
      var yr = Number(s.schoolYear);
      if (SCHOOL_YEARS.indexOf(yr) === -1) { outOfRangeYears++; yr = 2027; }
      var enr = s.enrolledAt || (yr + "-02-01");
      var docs = emptyDocs();
      if (s.documents) {
        ALL_DOCS.forEach(function (d) { if (s.documents[d.key]) docs[d.key] = s.documents[d.key]; });
      }
      var pp = (s.status && s.status.progressaoParcial) || {};
      var tr = (s.status && s.status.transferido) || {};
      var df = (s.status && s.status.deixouDeFrequentar) || {};
      var trActive = Boolean(tr.active);
      var dfActive = trActive ? false : Boolean(df.active);
      var cid = String(s.classId);
      if (!classIdSet[cid]) orphanCount++;
      var prevs = Array.isArray(s.previousClasses) ? s.previousClasses.map(function (p) {
        return {
          classId: String(p.classId),
          className: String(p.className || ""),
          joinedAt: p.joinedAt || enr,
          cutAt: p.cutAt || enr,
          movedToClassId: String(p.movedToClassId || ""),
          movedToClassName: String(p.movedToClassName || ""),
          diaryNumber: parseDiaryNum(p.diaryNumber)
        };
      }) : [];
      return {
        id: String(s.id),
        name: sanitizeName(s.name) || "Sem nome",
        nameColor: validHex(s.nameColor) || undefined,
        classId: cid,
        schoolYear: yr,
        enrolledAt: enr,
        classJoinedAt: s.classJoinedAt || enr,
        diaryNumber: parseDiaryNum(s.diaryNumber),
        transferredFromClassName: s.transferredFromClassName || null,
        previousClasses: prevs,
        createdAt: s.createdAt || new Date().toISOString(),
        documents: docs,
        status: {
          suportePedagogico: (s.status && (s.status.suportePedagogico || s.status.especial)) || { active: false, recordedAt: null },
          progressaoParcial: { active: Boolean(pp.active), recordedAt: pp.recordedAt || null, subjects: pp.active ? (pp.subjects || "") : "" },
          transferido: { active: trActive, recordedAt: trActive ? (tr.recordedAt || null) : null, destination: trActive ? (tr.destination || "") : "" },
          deixouDeFrequentar: { active: dfActive, recordedAt: dfActive ? (df.recordedAt || null) : null }
        },
        history: Array.isArray(s.history) ? s.history.slice(0, 20) : []
      };
    });
    if (outOfRangeYears > 0) {
      warnings.push(outOfRangeYears + " registro(s) com ano fora de 2027–2040 foram ajustados para 2027.");
    }
    if (orphanCount > 0) {
      warnings.push(orphanCount + " aluno(s) estão vinculados a uma turma inexistente. Use o botão de recuperação abaixo para vinculá-los a \\"Turma recuperada\\".");
    }
    var normalized = {
      version: CURRENT_DB_VERSION,
      appearance: appearance,
      classes: classes,
      students: students,
      savedAt: typeof raw.savedAt === "string" ? raw.savedAt : undefined
    };
    syncDiaryNumbersForDb(normalized);
    return { db: normalized, warnings: warnings };
  }

  function normalizeDb(raw) {
    return normalizeDbWithWarnings(raw).db;
  }

  // Persisted physical diary numbers: never recalculate persisted numbers or reuse freed numbers
  function syncDiaryNumbersForDb(db) {
    if (!db || !Array.isArray(db.classes) || !Array.isArray(db.students)) return;
    var classById = Object.create(null);
    for (var ci = 0; ci < db.classes.length; ci++) classById[db.classes[ci].id] = db.classes[ci];

    var byClass = Object.create(null);
    for (var si = 0; si < db.students.length; si++) {
      var st = db.students[si];
      if (!byClass[st.classId]) byClass[st.classId] = [];
      byClass[st.classId].push(st);
      if (st.previousClasses) {
        for (var pi = 0; pi < st.previousClasses.length; pi++) {
          var pcId = st.previousClasses[pi].classId;
          if (pcId === st.classId) continue;
          if (!byClass[pcId]) byClass[pcId] = [];
          byClass[pcId].push(st);
        }
      }
    }

    var today = todayISO();
    for (var cIdx = 0; cIdx < db.classes.length; cIdx++) {
      var cls = db.classes[cIdx];
      var list = byClass[cls.id] || [];
      var cutoff = cls.schoolYear + "-02-15";
      var entries = [];
      var hasLate = false;
      var hasPersisted = false;
      var maxUsed = 0;

      for (var li = 0; li < list.length; li++) {
        var s = list[li];
        if (s.schoolYear !== cls.schoolYear) continue;
        if (s.classId === cls.id) {
          var jAt = s.classJoinedAt || s.enrolledAt;
          if (jAt > cutoff) hasLate = true;
          var dn = parseDiaryNum(s.diaryNumber);
          if (dn) { hasPersisted = true; if (dn > maxUsed) maxUsed = dn; }
          entries.push({ kind: "active", student: s, joinedAt: jAt, cutAt: null, diaryNumber: dn });
        }
        if (s.previousClasses) {
          for (var pj = 0; pj < s.previousClasses.length; pj++) {
            var p = s.previousClasses[pj];
            if (p.classId !== cls.id) continue;
            var pjAt = p.joinedAt || s.enrolledAt;
            if (pjAt > cutoff) hasLate = true;
            var pdn = parseDiaryNum(p.diaryNumber);
            if (pdn) { hasPersisted = true; if (pdn > maxUsed) maxUsed = pdn; }
            entries.push({ kind: "cut", student: s, prev: p, joinedAt: pjAt, cutAt: p.cutAt, diaryNumber: pdn });
          }
        }
      }

      var curNext = parseDiaryNum(cls.nextDiaryNumber) || 1;
      var highWater = Math.max(curNext, maxUsed + 1);
      var active = today > cutoff || hasLate || hasPersisted || curNext > 1;
      if (!active) continue;

      var missingInitial = [], missingLate = [];
      for (var ei = 0; ei < entries.length; ei++) {
        var en = entries[ei];
        if (en.diaryNumber) continue;
        if (en.kind === "cut" && en.cutAt && en.cutAt <= cutoff) continue;
        if (en.joinedAt <= cutoff) missingInitial.push(en);
        else missingLate.push(en);
      }

      missingInitial.sort(function (a, b) { return cmpNames(a.student.name, b.student.name); });
      missingLate.sort(function (a, b) {
        var dc = String(a.joinedAt).localeCompare(String(b.joinedAt));
        if (dc !== 0) return dc;
        var cc = String(a.student.createdAt).localeCompare(String(b.student.createdAt));
        if (cc !== 0) return cc;
        return cmpNames(a.student.name, b.student.name);
      });

      var toAssign = missingInitial.concat(missingLate);
      for (var ai = 0; ai < toAssign.length; ai++) {
        var target = toAssign[ai];
        var assigned = highWater++;
        if (target.kind === "active") target.student.diaryNumber = assigned;
        else target.prev.diaryNumber = assigned;
      }
      cls.nextDiaryNumber = highWater;
    }
  }

  function rebuildIndex() {
    idx.classMap = Object.create(null);
    idx.studentMap = Object.create(null);
    idx.classesByYear = Object.create(null);
    idx.studentsByYear = Object.create(null);
    idx.classCountsByYear = Object.create(null);

    for (var y = 0; y < SCHOOL_YEARS.length; y++) {
      var yr = SCHOOL_YEARS[y];
      idx.classesByYear[yr] = [];
      idx.studentsByYear[yr] = [];
      idx.classCountsByYear[yr] = Object.create(null);
    }

    for (var i = 0; i < state.db.classes.length; i++) {
      var c = state.db.classes[i];
      idx.classMap[c.id] = c;
      if (idx.classesByYear[c.schoolYear]) idx.classesByYear[c.schoolYear].push(c);
    }
    for (var y2 = 0; y2 < SCHOOL_YEARS.length; y2++) {
      idx.classesByYear[SCHOOL_YEARS[y2]].sort(function (a, b) {
        return a.name.localeCompare(b.name, "pt-BR", { numeric: true });
      });
    }

    for (var j = 0; j < state.db.students.length; j++) {
      var s = state.db.students[j];
      idx.studentMap[s.id] = s;
      if (idx.studentsByYear[s.schoolYear]) {
        idx.studentsByYear[s.schoolYear].push(s);
        idx.classCountsByYear[s.schoolYear][s.classId] = (idx.classCountsByYear[s.schoolYear][s.classId] || 0) + 1;
      }
    }
  }

  // Physical diary numbering (Feb 15 rule, respecting persisted diaryNumber and high-water mark)
  function buildClassRoster(classId, yr, studentsYear) {
    var cutoff = yr + "-02-15";
    var clsObj = idx.classMap[classId];
    var minNext = (clsObj && parseDiaryNum(clsObj.nextDiaryNumber)) || 1;
    var raw = [];
    for (var i = 0; i < studentsYear.length; i++) {
      var s = studentsYear[i];
      if (s.classId === classId) {
        raw.push({
          key: "active_" + s.id + "_" + classId,
          student: s,
          classId: classId,
          isCut: false,
          joinedAt: s.classJoinedAt || s.enrolledAt,
          cutAt: null,
          movedToClassName: null,
          transferredFromClassName: s.transferredFromClassName || null,
          diaryNumber: parseDiaryNum(s.diaryNumber)
        });
      }
      if (s.previousClasses && s.previousClasses.length) {
        for (var j = 0; j < s.previousClasses.length; j++) {
          var p = s.previousClasses[j];
          if (p.classId === classId) {
            raw.push({
              key: "cut_" + s.id + "_" + classId + "_" + j,
              student: s,
              classId: classId,
              isCut: true,
              joinedAt: p.joinedAt || s.enrolledAt,
              cutAt: p.cutAt,
              movedToClassName: p.movedToClassName || "",
              transferredFromClassName: null,
              diaryNumber: parseDiaryNum(p.diaryNumber)
            });
          }
        }
      }
    }

    var hasLate = false, hasPersisted = false, maxUsed = 0;
    for (var k = 0; k < raw.length; k++) {
      if (raw[k].joinedAt > cutoff) hasLate = true;
      if (raw[k].diaryNumber) {
        hasPersisted = true;
        if (raw[k].diaryNumber > maxUsed) maxUsed = raw[k].diaryNumber;
      }
    }
    var active = todayISO() > cutoff || hasLate || hasPersisted || minNext > 1;
    if (active) {
      var initial = [], late = [];
      for (var m = 0; m < raw.length; m++) {
        var r = raw[m];
        if (r.diaryNumber) continue;
        if (r.isCut && r.cutAt && r.cutAt <= cutoff) continue;
        if (r.joinedAt <= cutoff) initial.push(r);
        else late.push(r);
      }
      initial.sort(function (a, b) { return cmpNames(a.student.name, b.student.name); });
      late.sort(function (a, b) {
        var dc = String(a.joinedAt).localeCompare(String(b.joinedAt));
        if (dc !== 0) return dc;
        var cc = String(a.student.createdAt).localeCompare(String(b.student.createdAt));
        if (cc !== 0) return cc;
        return cmpNames(a.student.name, b.student.name);
      });
      var seq = Math.max(minNext, maxUsed + 1);
      for (var n1 = 0; n1 < initial.length; n1++) initial[n1].diaryNumber = seq++;
      for (var n2 = 0; n2 < late.length; n2++) late[n2].diaryNumber = seq++;
    }
    return raw;
  }

  function buildAllClassesRoster(yr) {
    var studentsYear = idx.studentsByYear[yr] || [];
    var classesYear = idx.classesByYear[yr] || [];
    var byClass = Object.create(null);
    for (var i = 0; i < studentsYear.length; i++) {
      var s = studentsYear[i];
      if (!byClass[s.classId]) byClass[s.classId] = [];
      byClass[s.classId].push(s);
      if (s.previousClasses) {
        for (var j = 0; j < s.previousClasses.length; j++) {
          var pc = s.previousClasses[j].classId;
          if (pc === s.classId) continue;
          if (!byClass[pc]) byClass[pc] = [];
          byClass[pc].push(s);
        }
      }
    }
    var numMap = Object.create(null);
    for (var c = 0; c < classesYear.length; c++) {
      var cid = classesYear[c].id;
      if (!byClass[cid]) continue;
      var roster = buildClassRoster(cid, yr, byClass[cid]);
      for (var r = 0; r < roster.length; r++) {
        if (!roster[r].isCut) numMap[roster[r].student.id] = roster[r].diaryNumber;
      }
    }
    return studentsYear.map(function (st) {
      var dn = parseDiaryNum(st.diaryNumber);
      return {
        key: "active_" + st.id + "_" + st.classId,
        student: st,
        classId: st.classId,
        isCut: false,
        joinedAt: st.classJoinedAt || st.enrolledAt,
        cutAt: null,
        movedToClassName: null,
        transferredFromClassName: st.transferredFromClassName || null,
        diaryNumber: dn != null ? dn : (numMap[st.id] != null ? numMap[st.id] : null)
      };
    });
  }

  // Persistence: Immediate save + synchronous localStorage mirror + IndexedDB + zero silent data loss
  function openIDB() {
    return new Promise(function (resolve, reject) {
      if (cachedIDB) return resolve(cachedIDB);
      if (!window.indexedDB) return resolve(null);
      try {
        var req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function () {
          if (!req.result.objectStoreNames.contains(IDB_STORE)) {
            req.result.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = function () {
          cachedIDB = req.result;
          cachedIDB.onclose = function () { cachedIDB = null; };
          resolve(cachedIDB);
        };
        req.onerror = function () {
          reject(req.error || new Error("Erro ao abrir banco local (IndexedDB)."));
        };
      } catch (e) {
        reject(e);
      }
    });
  }

  function hasPopulatedData(d) {
    return Boolean(d && ((Array.isArray(d.classes) && d.classes.length > 0) || (Array.isArray(d.students) && d.students.length > 0)));
  }

  function readSyncMirrorSafe() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        return { found: true, data: parsed, key: STORAGE_KEY };
      }
      for (var i = 0; i < LEGACY_STORAGE_KEYS.length; i++) {
        var lraw = localStorage.getItem(LEGACY_STORAGE_KEYS[i]);
        if (lraw) {
          return { found: true, data: JSON.parse(lraw), key: LEGACY_STORAGE_KEYS[i] };
        }
      }
      return { found: false, data: null, key: null };
    } catch (e) {
      return { found: true, corrupt: true, error: e };
    }
  }

  function writeSyncMirror(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      return false;
    }
  }

  function saveNow(opts) {
    if (!state.dbReady) return;
    var allowEmpty = Boolean(opts && opts.allowEmptyOverwrite);
    syncDiaryNumbersForDb(state.db);
    var snapshot = JSON.parse(JSON.stringify(state.db));
    snapshot.version = CURRENT_DB_VERSION;
    snapshot.savedAt = new Date().toISOString();
    state.db.savedAt = snapshot.savedAt;

    // Refuse accidental empty overwrite over populated mirror
    if (!allowEmpty && !hasPopulatedData(snapshot)) {
      var mir = readSyncMirrorSafe();
      if (mir.found && !mir.corrupt && hasPopulatedData(mir.data)) {
        state.saveStatus = "error";
        state.saveError = "Proteção ativa: o sistema bloqueou uma gravação vazia sobre dados existentes.";
        renderSaveStatus();
        renderSystemBanners();
        return;
      }
    }

    var mirrorOk = writeSyncMirror(snapshot);
    state.saveStatus = "saving";
    state.saveError = null;
    renderSaveStatus();

    saveQueue = saveQueue.then(function () {
      return openIDB().then(function (idb) {
        if (!idb) {
          if (!mirrorOk) throw new Error("Armazenamento local indisponível ou cheio.");
          return;
        }
        return new Promise(function (resolve, reject) {
          if (!allowEmpty && !hasPopulatedData(snapshot)) {
            var rtx = idb.transaction(IDB_STORE, "readonly");
            var greq = rtx.objectStore(IDB_STORE).get("main");
            greq.onsuccess = function () {
              if (hasPopulatedData(greq.result)) {
                return reject(new Error("Proteção ativa: tentativa bloqueada de sobrescrever banco preenchido com dados vazios."));
              }
              var wtx = idb.transaction(IDB_STORE, "readwrite");
              wtx.objectStore(IDB_STORE).put(snapshot, "main");
              wtx.oncomplete = function () { resolve(); };
              wtx.onerror = function () { reject(wtx.error || new Error("Falha ao gravar no banco local.")); };
              wtx.onabort = function () { reject(wtx.error || new Error("Gravação no banco local foi interrompida.")); };
            };
            greq.onerror = function () { reject(greq.error || new Error("Falha ao verificar banco local antes de salvar.")); };
          } else {
            var tx = idb.transaction(IDB_STORE, "readwrite");
            tx.objectStore(IDB_STORE).put(snapshot, "main");
            tx.oncomplete = function () { resolve(); };
            tx.onerror = function () { reject(tx.error || new Error("Falha ao gravar no banco local.")); };
            tx.onabort = function () { reject(tx.error || new Error("Gravação no banco local foi interrompida.")); };
          }
        });
      }).then(function () {
        state.saveStatus = "saved";
        state.lastSavedAt = snapshot.savedAt;
        state.saveError = null;
        renderSaveStatus();
        renderSystemBanners();
      }).catch(function (err) {
        state.saveStatus = "error";
        state.saveError = "Não foi possível salvar os dados: " + ((err && err.message) || "erro desconhecido") + ". Exporte um backup (.json) e tente novamente.";
        renderSaveStatus();
        renderSystemBanners();
      });
    });
  }

  function scheduleSave(opts) {
    saveNow(opts);
  }

  function validateRawDbCandidate(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.classes) || !Array.isArray(raw.students)) {
      return { ok: false, error: "Os dados salvos estão corrompidos ou incompletos. Nenhum dado foi apagado." };
    }
    var ver = Number(raw.version || 1);
    if (ver > CURRENT_DB_VERSION) {
      return { ok: false, error: "Estes dados foram salvos por uma versão mais nova do DocEscolar (v" + ver + "). Atualize o arquivo antes de abrir para não perder informações." };
    }
    return { ok: true };
  }

  // Scans stored (not yet normalized) data for school years outside
  // 2027-2040. Only explicit year values are flagged; a missing year is
  // derived later and is not invalid. Returns null when all years are valid.
  function findInvalidYearsRaw(raw) {
    if (!raw || !Array.isArray(raw.classes) || !Array.isArray(raw.students)) return null;
    var found = [];
    var classCount = 0;
    var studentCount = 0;
    function add(v) { var s = String(v); if (found.indexOf(s) === -1) found.push(s); }
    for (var i = 0; i < raw.classes.length; i++) {
      var y = raw.classes[i] && raw.classes[i].schoolYear;
      if (y !== undefined && y !== null && SCHOOL_YEARS.indexOf(Number(y)) === -1) { add(y); classCount++; }
    }
    for (var j = 0; j < raw.students.length; j++) {
      var y2 = raw.students[j] && raw.students[j].schoolYear;
      if (y2 !== undefined && y2 !== null && SCHOOL_YEARS.indexOf(Number(y2)) === -1) { add(y2); studentCount++; }
    }
    if (!found.length) return null;
    return { found: found, classCount: classCount, studentCount: studentCount };
  }

  // Finishes loading stored data. If it contains an invalid year, the data
  // is NOT remapped: the confirmation modal is shown instead and nothing is
  // saved. Only the explicit "Abrir mesmo assim" action normalizes it.
  function applyLoadedRaw(raw, done, extraWarnings) {
    var bad = findInvalidYearsRaw(raw);
    if (bad) {
      state.pendingInvalidYear = { info: bad, raw: raw };
      state.invalidYearCancelled = false;
      state.dbReady = false;
      state.loadError = null;
      state.systemWarnings = [];
      done();
      return;
    }
    var norm = normalizeDbWithWarnings(raw);
    state.db = norm.db;
    state.systemWarnings = norm.warnings.concat(extraWarnings || []);
    state.dbReady = true;
    state.loadError = null;
    if (state.db.savedAt) {
      state.lastSavedAt = state.db.savedAt;
      state.saveStatus = "saved";
    }
    done();
  }

  function loadStoredDB(done) {
    state.dbReady = false;
    state.loadError = null;
    var mirror = readSyncMirrorSafe();

    openIDB().then(function (idb) {
      if (!idb) return { found: false, data: null };
      return new Promise(function (resolve, reject) {
        try {
          var tx = idb.transaction(IDB_STORE, "readonly");
          var req = tx.objectStore(IDB_STORE).get("main");
          req.onsuccess = function () {
            resolve({ found: req.result !== undefined && req.result !== null, data: req.result || null });
          };
          req.onerror = function () {
            reject(req.error || new Error("Falha ao ler dados no banco local."));
          };
        } catch (e) {
          reject(e);
        }
      });
    }).then(function (idbRes) {
      if (mirror.corrupt && !idbRes.found) {
        state.loadError = "Não foi possível ler o espelho local (dados corrompidos). Nenhum dado foi apagado.";
        return done();
      }
      var chosen = null;
      if (idbRes.found && mirror.found && !mirror.corrupt) {
        var v1 = validateRawDbCandidate(idbRes.data);
        var v2 = validateRawDbCandidate(mirror.data);
        if (!v1.ok && !v2.ok) { state.loadError = v1.error; return done(); }
        if (v1.ok && !v2.ok) chosen = idbRes.data;
        else if (!v1.ok && v2.ok) chosen = mirror.data;
        else {
          var t1 = Date.parse(idbRes.data.savedAt || "") || 0;
          var t2 = Date.parse(mirror.data.savedAt || "") || 0;
          chosen = t2 > t1 ? mirror.data : idbRes.data;
        }
      } else if (idbRes.found) {
        var vi = validateRawDbCandidate(idbRes.data);
        if (!vi.ok) { state.loadError = vi.error; return done(); }
        chosen = idbRes.data;
      } else if (mirror.found && !mirror.corrupt) {
        var vm = validateRawDbCandidate(mirror.data);
        if (!vm.ok) { state.loadError = vm.error; return done(); }
        chosen = mirror.data;
      } else {
        chosen = INITIAL_DATA;
      }

      applyLoadedRaw(chosen, done);
    }).catch(function (err) {
      if (mirror.found && !mirror.corrupt) {
        var vm2 = validateRawDbCandidate(mirror.data);
        if (vm2.ok) {
          applyLoadedRaw(mirror.data, done, ["Aviso: o banco IndexedDB falhou ao abrir e o sistema carregou o espelho de segurança."]);
          return;
        }
      }
      state.dbReady = false;
      state.loadError = "Não foi possível carregar os dados salvos (" + ((err && err.message) || "erro de leitura") + "). Para proteger seus registros, o salvamento foi bloqueado.";
      done();
    });
  }

  // Exports
  var EXPORT_HEADERS = [
    "Ano Letivo", "Turma", "Turno", "Nº Diário", "Situação na Turma", "Nome do Aluno",
    "Data de Matrícula", "Inclusão na Turma", "Exige Boletim Escolar",
    "Protocolo de Transferência", "Entrega Protocolo", "Boletim Escolar", "Entrega Boletim Escolar",
    "Certidão de Nascimento", "Entrega Certidão", "RG", "Entrega RG", "CPF", "Entrega CPF",
    "Comprovante de Residência", "Entrega Comprovante", "Foto 3x4 (Opcional)", "Entrega Foto",
    "Histórico Escolar", "Entrega Histórico",
    "Docs Obrigatórios", "Situação Documental", "Aluno que Necessita de Suporte Pedagógico", "Registro Suporte Pedagógico",
    "Progressão Parcial", "Disciplinas (Progressão Parcial)", "Registro Progressão Parcial",
    "Transferido (Escola)", "Destino da Transferência", "Registro Transferência",
    "Deixou de Frequentar", "Registro Deixou de Frequentar"
  ];

  function rosterItemToRow(item) {
    var s = item.student;
    var cls = idx.classMap[item.classId];
    var afterMay = requiresBoletim(s.enrolledAt);
    var p = getProgress(s);
    var sit = item.isCut
      ? "Cortado em " + fmtDateBR(item.cutAt) + (item.movedToClassName ? " → " + item.movedToClassName : "")
      : (item.transferredFromClassName ? "Ativo (incluído em " + fmtDateBR(item.joinedAt) + " · veio de " + item.transferredFromClassName + ")" : "Ativo");

    return [
      s.schoolYear,
      cls ? cls.name : "Sem turma",
      cls ? cls.shift : "—",
      item.diaryNumber != null ? String(item.diaryNumber) : "—",
      sit,
      s.name,
      fmtDateBR(s.enrolledAt),
      fmtDateBR(item.joinedAt),
      afterMay ? "Sim (a partir de maio)" : "Não",
      s.documents.protocoloTransferencia.delivered ? "Entregue" : "Pendente",
      s.documents.protocoloTransferencia.delivered ? fmtDateTimeBR(s.documents.protocoloTransferencia.deliveredAt) : "",
      !afterMay ? "Não exigido" : (s.documents.boletimAnterior.delivered ? "Entregue" : "Pendente"),
      afterMay && s.documents.boletimAnterior.delivered ? fmtDateTimeBR(s.documents.boletimAnterior.deliveredAt) : "",
      s.documents.certidaoNascimento.delivered ? "Entregue" : "Pendente",
      s.documents.certidaoNascimento.delivered ? fmtDateTimeBR(s.documents.certidaoNascimento.deliveredAt) : "",
      s.documents.rg.delivered ? "Entregue" : "Pendente",
      s.documents.rg.delivered ? fmtDateTimeBR(s.documents.rg.deliveredAt) : "",
      s.documents.cpf.delivered ? "Entregue" : "Pendente",
      s.documents.cpf.delivered ? fmtDateTimeBR(s.documents.cpf.deliveredAt) : "",
      s.documents.comprovanteResidencia.delivered ? "Entregue" : "Pendente",
      s.documents.comprovanteResidencia.delivered ? fmtDateTimeBR(s.documents.comprovanteResidencia.deliveredAt) : "",
      s.documents.foto.delivered ? "Entregue" : "Opcional (não entregue)",
      s.documents.foto.delivered ? fmtDateTimeBR(s.documents.foto.deliveredAt) : "",
      s.documents.historicoEscolar.delivered ? "Entregue" : "Pendente",
      s.documents.historicoEscolar.delivered ? fmtDateTimeBR(s.documents.historicoEscolar.deliveredAt) : "",
      p.delivered + "/" + p.total,
      p.isComplete ? "Completa" : "Pendente",
      s.status.suportePedagogico.active ? "Sim" : "Não",
      s.status.suportePedagogico.active ? fmtDateTimeBR(s.status.suportePedagogico.recordedAt) : "",
      s.status.progressaoParcial.active ? "Sim" : "Não",
      s.status.progressaoParcial.active ? (s.status.progressaoParcial.subjects || "Não informada") : "",
      s.status.progressaoParcial.active ? fmtDateTimeBR(s.status.progressaoParcial.recordedAt) : "",
      s.status.transferido.active ? "Sim" : "Não",
      s.status.transferido.active ? (s.status.transferido.destination || "Não informado") : "",
      s.status.transferido.active ? fmtDateTimeBR(s.status.transferido.recordedAt) : "",
      s.status.deixouDeFrequentar.active ? "Sim" : "Não",
      s.status.deixouDeFrequentar.active ? fmtDateTimeBR(s.status.deixouDeFrequentar.recordedAt) : ""
    ];
  }

  function getExportRoster() {
    if (state.exportScope === "class" && state.classId !== "all") {
      var cls = idx.classMap[state.classId];
      return {
        items: buildClassRoster(state.classId, state.year, idx.studentsByYear[state.year] || []).sort(function (a, b) {
          return cmpNames(a.student.name, b.student.name);
        }),
        label: state.year + "-" + (cls ? cls.name.replace(/[^a-z0-9]+/gi, "-") : "turma"),
        subtitle: "Turma " + (cls ? cls.name + " (" + cls.shift + ")" : "") + " · Ano Letivo " + state.year,
        showClassCol: false
      };
    }
    if (state.exportScope === "year") {
      return {
        items: buildAllClassesRoster(state.year).sort(function (a, b) {
          return cmpNames(a.student.name, b.student.name);
        }),
        label: "ano-" + state.year,
        subtitle: "Todas as turmas · Ano Letivo " + state.year,
        showClassCol: true
      };
    }
    var all = [];
    for (var i = 0; i < SCHOOL_YEARS.length; i++) {
      var yr = SCHOOL_YEARS[i];
      if ((idx.studentsByYear[yr] || []).length) {
        all = all.concat(buildAllClassesRoster(yr));
      }
    }
    all.sort(function (a, b) {
      if (a.student.schoolYear !== b.student.schoolYear) return a.student.schoolYear - b.student.schoolYear;
      return cmpNames(a.student.name, b.student.name);
    });
    return { items: all, label: "2027-2040", subtitle: "Todos os anos letivos (2027–2040)", showClassCol: true };
  }

  function downloadFile(content, mime, filename) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }

  function exportAutoBackupJSON(reason) {
    var filename = "docescolar-backup-antes-de-" + reason + "-" + todayISO() + ".json";
    downloadFile(JSON.stringify(state.db, null, 2), "application/json;charset=utf-8;", filename);
    return filename;
  }

  function exportCSV(items, label) {
    var escCsv = function (v) {
      var s = String(v == null ? "" : v);
      if (/^[\\t\\r\\n ]*[=+\\-@|%]/.test(s)) s = "'" + s;
      return (s.indexOf(";") !== -1 || s.indexOf('"') !== -1 || s.indexOf("\\n") !== -1 || s.indexOf("\\r") !== -1) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    var lines = [EXPORT_HEADERS.map(escCsv).join(";")];
    for (var i = 0; i < items.length; i++) {
      lines.push(rosterItemToRow(items[i]).map(escCsv).join(";"));
    }
    downloadFile("\\uFEFF" + lines.join("\\r\\n"), "text/csv;charset=utf-8;", "docescolar-" + label + "-" + todayISO() + ".csv");
  }

  function exportExcelXML(items, label) {
    var xmlEsc = function (v) {
      return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    };
    var rowXml = function (arr, isHead) {
      var out = "<Row>";
      for (var i = 0; i < arr.length; i++) {
        out += '<Cell' + (isHead ? ' ss:StyleID="h"' : '') + '><Data ss:Type="String">' + xmlEsc(arr[i]) + "</Data></Cell>";
      }
      return out + "</Row>";
    };
    var buildSheet = function (name, list, emptyMsg) {
      var s = ['<Worksheet ss:Name="' + xmlEsc(name) + '"><Table>'];
      if (!list.length) {
        s.push(rowXml(["Aviso"], true));
        s.push(rowXml([emptyMsg], false));
      } else {
        s.push(rowXml(EXPORT_HEADERS, true));
        for (var j = 0; j < list.length; j++) s.push(rowXml(rosterItemToRow(list[j]), false));
      }
      s.push("</Table></Worksheet>");
      return s.join("");
    };
    var supList = items.filter(function (x) { return !x.isCut && x.student.status.suportePedagogico.active; });
    var progList = items.filter(function (x) { return !x.isCut && x.student.status.progressaoParcial.active; });
    var chunks = [
      '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>',
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
      '<Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/></Style></Styles>',
      buildSheet("Geral", items, "Nenhum aluno neste recorte."),
      buildSheet("Suporte Pedagogico", supList, "Nenhum aluno marcado em Suporte Pedagógico."),
      buildSheet("Progressao Parcial", progList, "Nenhum aluno marcado em Progressão Parcial."),
      "</Workbook>"
    ];
    downloadFile(chunks.join(""), "application/vnd.ms-excel;charset=utf-8;", "docescolar-" + label + "-" + todayISO() + ".xls");
  }

  // Zero-dependency offline binary PDF 1.4 writer with Outlines bookmarks and 3 exclusive tabs
  function exportPDF(items, subtitle, label, showClassCol) {
    var WINANSI = { 8364:128, 8218:130, 402:131, 8222:132, 8230:133, 8224:134, 8225:135, 710:136, 8240:137, 352:138, 8249:139, 338:140, 381:142, 8216:145, 8217:146, 8220:147, 8221:148, 8226:149, 8211:150, 8212:151, 732:152, 8482:153, 353:154, 8250:155, 339:156, 382:158, 376:159 };
    function pdfStr(txt) {
      var s = String(txt == null ? "" : txt).replace(/\\u2192/g, "->").replace(/[\\r\\n\\t]+/g, " ");
      var out = "(";
      for (var i = 0; i < s.length; i++) {
        var code = s.charCodeAt(i);
        var b = 63;
        if (code >= 32 && code <= 126) b = code;
        else if (code >= 160 && code <= 255) b = code;
        else if (WINANSI[code]) b = WINANSI[code];
        if (b === 40 || b === 41 || b === 92) out += "\\\\" + String.fromCharCode(b);
        else if (b >= 32 && b <= 126) out += String.fromCharCode(b);
        else out += "\\\\" + ("000" + b.toString(8)).slice(-3);
      }
      return out + ")";
    }
    function trunc(t, n) { var s = String(t == null ? "" : t).trim(); return s.length <= n ? s : s.slice(0, Math.max(1, n - 1)) + "..."; }
    function wrapTxt(t, maxC, maxL) {
      var words = String(t == null ? "" : t).trim().split(/\\s+/).filter(Boolean);
      if (!words.length) return [""];
      var lines = [], cur = "";
      for (var wi = 0; wi < words.length; wi++) {
        var w = words[wi];
        if (!cur) cur = w;
        else if (cur.length + 1 + w.length <= maxC) cur += " " + w;
        else { lines.push(cur); cur = w; if (lines.length === maxL - 1) break; }
      }
      if (cur) lines.push(cur);
      var used = lines.join(" ").split(/\\s+/).length;
      if (used < words.length && lines.length) {
        lines[lines.length - 1] = trunc(lines[lines.length - 1] + " " + words.slice(used).join(" "), maxC);
      }
      return lines.slice(0, maxL).map(function (l) { return trunc(l, maxC); });
    }
    var accHex = (state.db.appearance && validHex(state.db.appearance.accentColor)) || "#1d4ed8";
    var ar = (parseInt(accHex.slice(1, 3), 16) / 255).toFixed(3);
    var ag = (parseInt(accHex.slice(3, 5), 16) / 255).toFixed(3);
    var ab = (parseInt(accHex.slice(5, 7), 16) / 255).toFixed(3);
    var PAGE_W = 842, PAGE_H = 595, MX = 28, TW = 786;
    var cols = showClassCol
      ? [["num","Nº",26,"c"],["name","Nome do Aluno",204,"l"],["cls","Turma",58,"l"],["mat","Matrícula",54,"c"],["prot","Prot.",34,"c"],["bol","Bol.",34,"c"],["cert","Cert.",34,"c"],["rg","RG",32,"c"],["cpf","CPF",32,"c"],["comp","Comp.",36,"c"],["foto","Foto*",34,"c"],["hist","Hist.",34,"c"],["sit","Docs",44,"c"],["occ","Ocorrências",130,"l"]]
      : [["num","Nº",28,"c"],["name","Nome do Aluno",242,"l"],["mat","Matrícula",58,"c"],["prot","Prot.",36,"c"],["bol","Bol.",36,"c"],["cert","Cert.",36,"c"],["rg","RG",34,"c"],["cpf","CPF",34,"c"],["comp","Comp.",38,"c"],["foto","Foto*",36,"c"],["hist","Hist.",36,"c"],["sit","Docs",44,"c"],["occ","Ocorrências",128,"l"]];
    function calcColX(arr) { var xs = [], c = MX; for (var i = 0; i < arr.length; i++) { xs.push(c); c += arr[i][2]; } return xs; }
    var colX = calcColX(cols);

    var activeItems = items.filter(function (x) { return !x.isCut; });
    var compCount = activeItems.filter(function (x) { return getProgress(x.student).isComplete; }).length;
    var pendCount = activeItems.length - compCount;
    var suporteItems = activeItems.filter(function (x) { return x.student.status.suportePedagogico.active; });
    var progItems = activeItems.filter(function (x) { return x.student.status.progressaoParcial.active; });
    var genDt = fmtDateTimeBR(new Date().toISOString());

    var pages = [], bookmarks = [], cmds = [];
    function dText(t, x, y, sz, bold, r, g, b) {
      cmds.push("BT /" + (bold ? "F2" : "F1") + " " + sz + " Tf " + r + " " + g + " " + b + " rg 1 0 0 1 " + x.toFixed(1) + " " + y.toFixed(1) + " Tm " + pdfStr(t) + " Tj ET");
    }
    function dRect(x, y, w, h, r, g, b) {
      cmds.push(r + " " + g + " " + b + " rg " + x.toFixed(1) + " " + y.toFixed(1) + " " + w.toFixed(1) + " " + h.toFixed(1) + " re f");
    }
    function dLine(x1, y1, x2, y2, w, r, g, b) {
      cmds.push(w + " w " + r + " " + g + " " + b + " RG " + x1.toFixed(1) + " " + y1.toFixed(1) + " m " + x2.toFixed(1) + " " + y2.toFixed(1) + " l S");
    }
    function dTabStrip(activeIdx) {
      var sh = 18, sy = PAGE_H - 18 - sh;
      var tabs = [
        ["1. Listagem Geral (" + activeItems.length + ")", 220, [ar, ag, ab]],
        ["2. Suporte Pedagógico (" + suporteItems.length + ")", 268, [0.114, 0.306, 0.847]],
        ["3. Progressão Parcial (" + progItems.length + ")", 268, [0.427, 0.157, 0.851]]
      ];
      var tx = MX;
      for (var ti = 0; ti < tabs.length; ti++) {
        var tb = tabs[ti], act = ti === activeIdx;
        if (act) {
          dRect(tx, sy, tb[1], sh, tb[2][0], tb[2][1], tb[2][2]);
          dText(tb[0], tx + 10, sy + 5.5, 7.8, true, 1, 1, 1);
        } else {
          dRect(tx, sy, tb[1], sh, 0.92, 0.94, 0.97);
          dLine(tx, sy, tx + tb[1], sy, 0.6, 0.78, 0.82, 0.88);
          dLine(tx, sy + sh, tx + tb[1], sy + sh, 0.6, 0.78, 0.82, 0.88);
          dLine(tx, sy, tx, sy + sh, 0.6, 0.78, 0.82, 0.88);
          dLine(tx + tb[1], sy, tx + tb[1], sy + sh, 0.6, 0.78, 0.82, 0.88);
          dText(tb[0], tx + 10, sy + 5.5, 7.6, false, 0.35, 0.4, 0.48);
        }
        tx += tb[1] + 15;
      }
      return sy;
    }

    // Section 1: Listagem Geral
    bookmarks.push({ title: "Listagem Geral de Alunos (" + activeItems.length + ")", pageIndex: 0 });
    function startGeneralPage(first) {
      cmds = [];
      var sy = dTabStrip(0);
      var bh = first ? 48 : 32;
      var by = sy - 4 - bh;
      dRect(MX, by, TW, bh, ar, ag, ab);
      if (first) {
        dText("DocEscolar — Controle de Documentação Escolar", MX + 14, by + 29, 13.5, true, 1, 1, 1);
        dText(subtitle + "   |   Gerado em " + genDt, MX + 14, by + 12, 8.2, false, 0.92, 0.95, 1);
        dText("Ativos: " + activeItems.length + "  |  Completos: " + compCount + "  |  Pendentes: " + pendCount, PAGE_W - MX - 216, by + 28, 8.2, true, 1, 1, 1);
        dText("Suporte Pedagógico: " + suporteItems.length + "  |  Progressão Parcial: " + progItems.length, PAGE_W - MX - 216, by + 13, 7.8, false, 0.92, 0.95, 1);
      } else {
        dText("DocEscolar — " + subtitle + " (continuação)", MX + 14, by + 11, 10, true, 1, 1, 1);
      }
      var hy = by - 24;
      dRect(MX, hy, TW, 20, 0.91, 0.94, 0.97);
      dLine(MX, hy, MX + TW, hy, 0.8, 0.72, 0.78, 0.85);
      dLine(MX, hy + 20, MX + TW, hy + 20, 0.8, 0.72, 0.78, 0.85);
      for (var k = 0; k < cols.length; k++) {
        var col = cols[k], x = colX[k];
        var tx = col[3] === "c" ? x + Math.max(4, (col[2] - col[1].length * 4.2) / 2) : x + 5;
        dText(col[1], tx, hy + 6.5, 8, true, 0.12, 0.16, 0.24);
      }
      return hy;
    }
    function dDoc(deliv, opt, appl, x, w, y) {
      if (!appl) { dText("-", x + w / 2 - 2, y, 8, false, 0.58, 0.62, 0.68); return; }
      if (deliv) dText("OK", x + w / 2 - 6, y, 7.8, true, 0.08, 0.5, 0.24);
      else if (opt) dText("Opc.", x + w / 2 - 9, y, 7.2, false, 0.5, 0.55, 0.62);
      else dText("Pend.", x + w / 2 - 11, y, 7.2, false, 0.72, 0.16, 0.16);
    }

    var curY = startGeneralPage(true);
    for (var ri = 0; ri < items.length; ri++) {
      var it = items[ri], s = it.student;
      var hasSub = it.isCut || Boolean(it.transferredFromClassName);
      var rh = hasSub ? 27 : 19;
      if (curY - rh < 42) { pages.push(cmds.join("\\n")); curY = startGeneralPage(false); }
      var rb = curY - rh;
      if (it.isCut) dRect(MX, rb, TW, rh, 0.98, 0.95, 0.95);
      else if (ri % 2 === 1) dRect(MX, rb, TW, rh, 0.96, 0.97, 0.99);
      dLine(MX, rb, MX + TW, rb, 0.4, 0.85, 0.88, 0.92);

      var prog = getProgress(s);
      var am = requiresBoletim(s.enrolledAt);
      var ty = hasSub ? rb + 15 : rb + 6;
      var occ = [];
      if (s.status.suportePedagogico.active) occ.push("Suporte Ped.");
      if (s.status.progressaoParcial.active) occ.push(s.status.progressaoParcial.subjects ? "Prog. Parcial (" + s.status.progressaoParcial.subjects + ")" : "Prog. Parcial");
      if (s.status.transferido.active) occ.push(s.status.transferido.destination ? "Transf: " + s.status.transferido.destination : "Transf.");
      if (s.status.deixouDeFrequentar.active) occ.push("Deixou freq.");
      var occTxt = occ.length ? trunc(occ.join("; "), 28) : "-";

      for (var ck = 0; ck < cols.length; ck++) {
        var colKey = cols[ck][0], cw = cols[ck][2], x0 = colX[ck];
        if (colKey === "num") {
          var nl = it.diaryNumber != null ? String(it.diaryNumber) : "-";
          dText(nl, x0 + Math.max(4, (cw - nl.length * 4.5) / 2), ty, 8, true, it.isCut ? 0.5 : 0.12, it.isCut ? 0.53 : 0.16, it.isCut ? 0.58 : 0.24);
        } else if (colKey === "name") {
          var mc = showClassCol ? 38 : 48;
          var nt = trunc(s.name, mc);
          dText(nt, x0 + 5, ty, 8.2, !it.isCut, it.isCut ? 0.45 : 0.06, it.isCut ? 0.48 : 0.09, it.isCut ? 0.53 : 0.16);
          if (it.isCut) {
            dLine(x0 + 5, ty + 2.8, x0 + 5 + Math.min(cw - 12, nt.length * 4.4), ty + 2.8, 0.7, 0.72, 0.14, 0.14);
            dText(trunc("Cortado em " + fmtDateBR(it.cutAt) + (it.movedToClassName ? " -> " + it.movedToClassName : ""), mc + 6), x0 + 5, rb + 4.5, 6.8, false, 0.72, 0.12, 0.12);
          } else if (it.transferredFromClassName) {
            dText(trunc("Incluído em " + fmtDateBR(it.joinedAt) + " (veio de " + it.transferredFromClassName + ")", mc + 6), x0 + 5, rb + 4.5, 6.8, false, 0.11, 0.3, 0.75);
          }
        } else if (colKey === "cls") {
          var cl = idx.classMap[it.classId];
          dText(trunc(cl ? cl.name : "-", 12), x0 + 5, ty, 7.8, false, 0.25, 0.31, 0.4);
        } else if (colKey === "mat") {
          dText(fmtDateBR(s.enrolledAt), x0 + 6, ty, 7.6, false, 0.25, 0.31, 0.4);
        } else if (colKey === "prot") dDoc(s.documents.protocoloTransferencia.delivered, false, true, x0, cw, ty);
        else if (colKey === "bol") dDoc(s.documents.boletimAnterior.delivered, false, am, x0, cw, ty);
        else if (colKey === "cert") dDoc(s.documents.certidaoNascimento.delivered, false, true, x0, cw, ty);
        else if (colKey === "rg") dDoc(s.documents.rg.delivered, false, true, x0, cw, ty);
        else if (colKey === "cpf") dDoc(s.documents.cpf.delivered, false, true, x0, cw, ty);
        else if (colKey === "comp") dDoc(s.documents.comprovanteResidencia.delivered, false, true, x0, cw, ty);
        else if (colKey === "foto") dDoc(s.documents.foto.delivered, true, true, x0, cw, ty);
        else if (colKey === "hist") dDoc(s.documents.historicoEscolar.delivered, false, true, x0, cw, ty);
        else if (colKey === "sit") {
          var rt = it.isCut ? "Cort." : prog.delivered + "/" + prog.total;
          dText(rt, x0 + Math.max(4, (cw - rt.length * 4.4) / 2), ty, 7.8, true, it.isCut ? 0.55 : prog.isComplete ? 0.08 : 0.72, it.isCut ? 0.55 : prog.isComplete ? 0.5 : 0.32, it.isCut ? 0.55 : prog.isComplete ? 0.24 : 0.06);
        } else if (colKey === "occ") {
          dText(occTxt, x0 + 5, ty, 7.4, false, 0.28, 0.33, 0.41);
        }
      }
      curY = rb;
    }
    pages.push(cmds.join("\\n"));

    // Section 2: Exclusive Tab — Suporte Pedagógico
    bookmarks.push({ title: "Suporte Pedagógico (" + suporteItems.length + ")", pageIndex: pages.length });
    var supCols = [["num","Nº",32,"c"],["name","Nome do Aluno",226,"l"],["cls","Turma / Turno",102,"l"],["mat","Matrícula",64,"c"],["rec","Registro Suporte Ped.",96,"c"],["docs","Docs Obrig.",64,"c"],["obs","Progressão Parcial / Outras Ocorrências",202,"l"]];
    var supX = calcColX(supCols);
    function startSupPage(first) {
      cmds = [];
      var sy = dTabStrip(1), bh = first ? 48 : 32, by = sy - 4 - bh;
      dRect(MX, by, TW, bh, 0.114, 0.306, 0.847);
      if (first) {
        dText("Aba Exclusiva — Alunos que Necessitam de Suporte Pedagógico", MX + 14, by + 29, 13, true, 1, 1, 1);
        dText(subtitle + "   |   Total nesta aba: " + suporteItems.length + " aluno(s)   |   Gerado em " + genDt, MX + 14, by + 12, 8.2, false, 0.92, 0.95, 1);
      } else {
        dText("Aba Exclusiva — Suporte Pedagógico · " + subtitle + " (continuação)", MX + 14, by + 11, 10, true, 1, 1, 1);
      }
      var hy = by - 24;
      dRect(MX, hy, TW, 20, 0.9, 0.94, 0.99);
      dLine(MX, hy, MX + TW, hy, 0.8, 0.65, 0.76, 0.92);
      dLine(MX, hy + 20, MX + TW, hy + 20, 0.8, 0.65, 0.76, 0.92);
      for (var k = 0; k < supCols.length; k++) {
        var c = supCols[k], x = supX[k];
        dText(c[1], c[3] === "c" ? x + Math.max(4, (c[2] - c[1].length * 4.2) / 2) : x + 6, hy + 6.5, 8, true, 0.1, 0.2, 0.42);
      }
      return hy;
    }
    curY = startSupPage(true);
    if (!suporteItems.length) {
      var by0 = curY - 46;
      dRect(MX, by0, TW, 38, 0.97, 0.98, 1);
      dLine(MX, by0, MX + TW, by0, 0.6, 0.8, 0.86, 0.94);
      dText('Nenhum aluno marcado como "Aluno que Necessita de Suporte Pedagógico" neste recorte.', MX + 16, by0 + 15, 9, false, 0.38, 0.44, 0.52);
    } else {
      for (var si = 0; si < suporteItems.length; si++) {
        var sit = suporteItems[si], ss = sit.student, scl = idx.classMap[ss.classId], spg = getProgress(ss);
        var oOcc = [];
        if (ss.status.progressaoParcial.active) oOcc.push(ss.status.progressaoParcial.subjects ? "Prog. Parcial: " + ss.status.progressaoParcial.subjects : "Progressão Parcial");
        if (ss.status.transferido.active) oOcc.push(ss.status.transferido.destination ? "Transf: " + ss.status.transferido.destination : "Transferido");
        if (ss.status.deixouDeFrequentar.active) oOcc.push("Deixou de Frequentar");
        var obsL = oOcc.length ? wrapTxt(oOcc.join(" | "), 44, 2) : ["-"];
        var srh = obsL.length > 1 ? 27 : 20;
        if (curY - srh < 42) { pages.push(cmds.join("\\n")); curY = startSupPage(false); }
        var srb = curY - srh;
        if (si % 2 === 1) dRect(MX, srb, TW, srh, 0.96, 0.97, 1);
        dLine(MX, srb, MX + TW, srb, 0.4, 0.85, 0.88, 0.93);
        var sty = obsL.length > 1 ? srb + 15 : srb + 6.5;
        var snl = sit.diaryNumber != null ? String(sit.diaryNumber) : "-";
        dText(snl, supX[0] + Math.max(4, (supCols[0][2] - snl.length * 4.5) / 2), sty, 8.2, true, 0.12, 0.16, 0.24);
        dText(trunc(ss.name, 45), supX[1] + 6, sty, 8.4, true, 0.06, 0.09, 0.16);
        dText(trunc(scl ? scl.name + " (" + scl.shift + ")" : "Sem turma", 20), supX[2] + 6, sty, 8, false, 0.22, 0.28, 0.38);
        dText(fmtDateBR(ss.enrolledAt), supX[3] + 9, sty, 7.8, false, 0.25, 0.31, 0.4);
        dText(fmtDateTimeBR(ss.status.suportePedagogico.recordedAt), supX[4] + 10, sty, 7.6, false, 0.11, 0.3, 0.72);
        var sdr = spg.delivered + "/" + spg.total;
        dText(sdr, supX[5] + Math.max(4, (supCols[5][2] - sdr.length * 4.5) / 2), sty, 8, true, spg.isComplete ? 0.08 : 0.72, spg.isComplete ? 0.5 : 0.32, spg.isComplete ? 0.24 : 0.06);
        dText(obsL[0], supX[6] + 6, sty, 7.8, false, 0.26, 0.31, 0.4);
        if (obsL.length > 1) dText(obsL[1], supX[6] + 6, srb + 5, 7.6, false, 0.26, 0.31, 0.4);
        curY = srb;
      }
    }
    pages.push(cmds.join("\\n"));

    // Section 3: Exclusive Tab — Progressão Parcial
    bookmarks.push({ title: "Progressão Parcial (" + progItems.length + ")", pageIndex: pages.length });
    var prCols = [["num","Nº",32,"c"],["name","Nome do Aluno",196,"l"],["cls","Turma / Turno",96,"l"],["mat","Matrícula",62,"c"],["subj","Disciplina(s) em Progressão Parcial",248,"l"],["rec","Data do Registro",90,"c"],["docs","Docs Obrig.",62,"c"]];
    var prX = calcColX(prCols);
    function startProgPage(first) {
      cmds = [];
      var sy = dTabStrip(2), bh = first ? 48 : 32, by = sy - 4 - bh;
      dRect(MX, by, TW, bh, 0.427, 0.157, 0.851);
      if (first) {
        dText("Aba Exclusiva — Alunos em Progressão Parcial", MX + 14, by + 29, 13, true, 1, 1, 1);
        dText(subtitle + "   |   Total nesta aba: " + progItems.length + " aluno(s)   |   Gerado em " + genDt, MX + 14, by + 12, 8.2, false, 0.95, 0.92, 1);
      } else {
        dText("Aba Exclusiva — Progressão Parcial · " + subtitle + " (continuação)", MX + 14, by + 11, 10, true, 1, 1, 1);
      }
      var hy = by - 24;
      dRect(MX, hy, TW, 20, 0.95, 0.93, 0.99);
      dLine(MX, hy, MX + TW, hy, 0.8, 0.78, 0.71, 0.92);
      dLine(MX, hy + 20, MX + TW, hy + 20, 0.8, 0.78, 0.71, 0.92);
      for (var k = 0; k < prCols.length; k++) {
        var c = prCols[k], x = prX[k];
        dText(c[1], c[3] === "c" ? x + Math.max(4, (c[2] - c[1].length * 4.2) / 2) : x + 6, hy + 6.5, 8, true, 0.28, 0.12, 0.52);
      }
      return hy;
    }
    curY = startProgPage(true);
    if (!progItems.length) {
      var pby0 = curY - 46;
      dRect(MX, pby0, TW, 38, 0.98, 0.97, 1);
      dLine(MX, pby0, MX + TW, pby0, 0.6, 0.86, 0.82, 0.95);
      dText("Nenhum aluno marcado em Progressão Parcial neste recorte.", MX + 16, pby0 + 15, 9, false, 0.38, 0.44, 0.52);
    } else {
      for (var pri = 0; pri < progItems.length; pri++) {
        var pit = progItems[pri], ps = pit.student, pcl = idx.classMap[ps.classId], ppg = getProgress(ps);
        var rSubj = String(ps.status.progressaoParcial.subjects || "").trim();
        var sLines = rSubj ? wrapTxt(rSubj, 50, 2) : ["Disciplina não informada"];
        var prh = sLines.length > 1 ? 27 : 20;
        if (curY - prh < 42) { pages.push(cmds.join("\\n")); curY = startProgPage(false); }
        var prb = curY - prh;
        if (pri % 2 === 1) dRect(MX, prb, TW, prh, 0.97, 0.96, 1);
        dLine(MX, prb, MX + TW, prb, 0.4, 0.86, 0.85, 0.93);
        var pty = sLines.length > 1 ? prb + 15 : prb + 6.5;
        var pnl = pit.diaryNumber != null ? String(pit.diaryNumber) : "-";
        dText(pnl, prX[0] + Math.max(4, (prCols[0][2] - pnl.length * 4.5) / 2), pty, 8.2, true, 0.12, 0.16, 0.24);
        dText(trunc(ps.name, 39), prX[1] + 6, pty, 8.4, true, 0.06, 0.09, 0.16);
        dText(trunc(pcl ? pcl.name + " (" + pcl.shift + ")" : "Sem turma", 19), prX[2] + 6, pty, 8, false, 0.22, 0.28, 0.38);
        dText(fmtDateBR(ps.enrolledAt), prX[3] + 8, pty, 7.8, false, 0.25, 0.31, 0.4);
        dText(sLines[0], prX[4] + 6, pty, 8.2, Boolean(rSubj), rSubj ? 0.35 : 0.52, rSubj ? 0.13 : 0.56, rSubj ? 0.68 : 0.62);
        if (sLines.length > 1) dText(sLines[1], prX[4] + 6, prb + 5, 8, true, 0.35, 0.13, 0.68);
        dText(fmtDateTimeBR(ps.status.progressaoParcial.recordedAt), prX[5] + 7, pty, 7.6, false, 0.28, 0.33, 0.41);
        var pdr = ppg.delivered + "/" + ppg.total;
        dText(pdr, prX[6] + Math.max(4, (prCols[6][2] - pdr.length * 4.5) / 2), pty, 8, true, ppg.isComplete ? 0.08 : 0.72, ppg.isComplete ? 0.5 : 0.32, ppg.isComplete ? 0.24 : 0.06);
        curY = prb;
      }
    }
    pages.push(cmds.join("\\n"));

    var totalP = pages.length;
    var objs = [], kids = [];
    for (var pi = 0; pi < totalP; pi++) kids.push((5 + pi * 2) + " 0 R");
    var outRootId = 5 + totalP * 2;
    objs.push("1 0 obj\\n<< /Type /Catalog /Pages 2 0 R /Outlines " + outRootId + " 0 R /PageMode /UseOutlines >>\\nendobj\\n");
    objs.push("2 0 obj\\n<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + totalP + " >>\\nendobj\\n");
    objs.push("3 0 obj\\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\\nendobj\\n");
    objs.push("4 0 obj\\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\\nendobj\\n");
    for (var p2 = 0; p2 < totalP; p2++) {
      var strm = pages[p2] +
        "\\n0.5 w 0.82 0.85 0.90 RG " + MX + " 32 m " + (MX + TW) + " 32 l S" +
        "\\nBT /F1 7.2 Tf 0.42 0.47 0.55 rg 1 0 0 1 " + MX + " 20 Tm " + pdfStr("*Foto 3x4 é opcional e não gera pendência documental. Inclui abas exclusivas de Suporte Pedagógico e Progressão Parcial.") + " Tj ET" +
        "\\nBT /F2 7.5 Tf 0.30 0.35 0.44 rg 1 0 0 1 " + (PAGE_W - MX - 66) + " 20 Tm " + pdfStr("Página " + (p2 + 1) + " de " + totalP) + " Tj ET";
      objs.push((5 + p2 * 2) + " 0 obj\\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + PAGE_W + " " + PAGE_H + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + (6 + p2 * 2) + " 0 R >>\\nendobj\\n");
      objs.push((6 + p2 * 2) + " 0 obj\\n<< /Length " + strm.length + " >>\\nstream\\n" + strm + "\\nendstream\\nendobj\\n");
    }
    var firstBm = outRootId + 1, lastBm = outRootId + bookmarks.length;
    objs.push(outRootId + " 0 obj\\n<< /Type /Outlines /First " + firstBm + " 0 R /Last " + lastBm + " 0 R /Count " + bookmarks.length + " >>\\nendobj\\n");
    for (var bm = 0; bm < bookmarks.length; bm++) {
      var bmId = firstBm + bm;
      var tgtPg = 5 + bookmarks[bm].pageIndex * 2;
      var prevP = bm > 0 ? " /Prev " + (bmId - 1) + " 0 R" : "";
      var nextP = bm < bookmarks.length - 1 ? " /Next " + (bmId + 1) + " 0 R" : "";
      objs.push(bmId + " 0 obj\\n<< /Title " + pdfStr(bookmarks[bm].title) + " /Parent " + outRootId + " 0 R" + prevP + nextP + " /Dest [" + tgtPg + " 0 R /Fit] >>\\nendobj\\n");
    }
    var pdf = "%PDF-1.4\\n%\\xE2\\xE3\\xCF\\xD3\\n";
    var offs = [0];
    for (var oi = 0; oi < objs.length; oi++) { offs.push(pdf.length); pdf += objs[oi]; }
    var xStart = pdf.length;
    pdf += "xref\\n0 " + (objs.length + 1) + "\\n0000000000 65535 f \\n";
    for (var xi = 1; xi <= objs.length; xi++) pdf += ("0000000000" + offs[xi]).slice(-10) + " 00000 n \\n";
    pdf += "trailer\\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\\nstartxref\\n" + xStart + "\\n%%EOF";

    var bytes = new Uint8Array(pdf.length);
    for (var bi = 0; bi < pdf.length; bi++) bytes[bi] = pdf.charCodeAt(bi) & 255;
    downloadFile(bytes, "application/pdf", "docescolar-" + label + "-" + todayISO() + ".pdf");
  }

  // Mount static shell ONCE so search input never loses focus and DOM work is minimal
  function mountShell() {
    var filterDefs = [
      ["all", "Todos"], ["pending", "Pendentes"], ["complete", "Completos"],
      ["afterMay", "Maio+ (Boletim)"], ["suportePedagogico", "Suporte Pedagógico"], ["progressaoParcial", "Prog. Parcial"], ["transferido", "Transferidos"], ["deixouDeFrequentar", "Deixou freq."]
    ];
    document.getElementById("app-shell").innerHTML =
      '<div id="load-error-box" style="display:none;max-width:540px;margin:64px auto;padding:24px" class="card"></div>' +
      '<div class="app" id="app-root">' +
        '<aside class="sidebar no-print">' +
          '<div class="sb-brand"><span>DocEscolar</span><span class="mono" style="font-size:11px;color:#64748b">v1.3</span></div>' +
          '<div class="sb-section" id="sb-year-box"></div>' +
          '<div class="sb-nav" id="sb-classes-box"></div>' +
          '<div class="sb-footer" style="display:flex;flex-direction:column;gap:8px">' +
            '<button type="button" class="sb-btn" data-action="open-colors">Aparência e Cores</button>' +
            '<button type="button" class="sb-btn" data-action="open-export">Exportar PDF / Excel / Backup</button>' +
          '</div>' +
        '</aside>' +
        '<div class="main">' +
          '<header class="topbar no-print">' +
            '<div class="breadcrumb" id="topbar-breadcrumb"></div>' +
            '<div class="top-actions">' +
              '<span id="save-status-pill" style="font-size:12px;color:var(--ink-3);white-space:nowrap"></span>' +
              '<button type="button" class="btn btn-secondary" data-action="open-colors">Cores</button>' +
              '<button type="button" class="btn btn-secondary" data-action="open-export">Exportar</button>' +
              '<button type="button" class="btn btn-primary" data-action="new-student">+ Novo aluno</button>' +
            '</div>' +
          '</header>' +
          '<main class="workspace">' +
            '<div id="system-banners" class="no-print"></div>' +
            '<div class="kpi-strip" id="kpi-strip"></div>' +
            '<div class="toolbar no-print">' +
              '<div class="toolbar-left">' +
                '<input type="search" id="search-box" class="search-input" placeholder="Buscar nome, nº, turma ou destino..." />' +
                '<div class="seg-group" id="filter-group">' +
                  filterDefs.map(function (f) {
                    return '<button type="button" class="seg-btn' + (f[0] === "all" ? " active" : "") + '" data-filter="' + f[0] + '">' + f[1] + '</button>';
                  }).join("") +
                '</div>' +
              '</div>' +
              '<div style="display:flex;align-items:center;gap:8px">' +
                '<select id="sort-select" class="select-input">' +
                  '<option value="nameAsc">Nome (A–Z)</option>' +
                  '<option value="nameDesc">Nome (Z–A)</option>' +
                  '<option value="diaryNumber">Número do diário</option>' +
                  '<option value="enrolledDesc">Matrícula recente</option>' +
                  '<option value="pendingFirst">Mais pendentes</option>' +
                '</select>' +
                '<div class="seg-group" id="view-group">' +
                  '<button type="button" class="seg-btn active" data-view="ledger">Ficha</button>' +
                  '<button type="button" class="seg-btn" data-view="spreadsheet">Planilha</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div id="content-area"></div>' +
          '</main>' +
        '</div>' +
      '</div>' +
      '<div id="modal-root"></div>';

    // Static listeners bound ONCE
    var searchEl = document.getElementById("search-box");
    searchEl.addEventListener("input", function () {
      var val = searchEl.value;
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        state.search = val;
        state.page = 1;
        renderContentOnly();
      }, 160);
    });

    document.getElementById("sort-select").addEventListener("change", function (e) {
      state.sort = e.target.value;
      state.page = 1;
      renderContentOnly();
    });

    // Single delegated click & change listener for the entire app
    document.getElementById("app-shell").addEventListener("click", handleDelegatedClick);
    document.getElementById("app-shell").addEventListener("change", handleDelegatedChange);
    document.getElementById("app-shell").addEventListener("submit", handleDelegatedSubmit);
  }

  function renderSidebarAndHeader() {
    var classesYear = idx.classesByYear[state.year] || [];
    var studentsYear = idx.studentsByYear[state.year] || [];
    var counts = idx.classCountsByYear[state.year] || {};
    var yrIdx = SCHOOL_YEARS.indexOf(state.year);

    if (state.classId !== "all" && !classesYear.some(function (c) { return c.id === state.classId; })) {
      state.classId = "all";
    }
    var selectedClass = state.classId === "all" ? null : idx.classMap[state.classId];
    var capPct = Math.min(100, Math.round((studentsYear.length / MAX_STUDENTS_PER_YEAR) * 100));

    document.getElementById("sb-year-box").innerHTML =
      '<div class="sb-label-row"><span>Ano letivo</span><span class="mono">2027–2040</span></div>' +
      '<div class="year-stepper">' +
        '<button type="button" class="yr-nav" data-action="prev-year"' + (yrIdx <= 0 ? " disabled" : "") + '>‹</button>' +
        '<select id="year-select" class="yr-select">' +
          SCHOOL_YEARS.map(function (yr) { return '<option value="' + yr + '"' + (yr === state.year ? " selected" : "") + '>' + yr + '</option>'; }).join("") +
        '</select>' +
        '<button type="button" class="yr-nav" data-action="next-year"' + (yrIdx >= SCHOOL_YEARS.length - 1 ? " disabled" : "") + '>›</button>' +
      '</div>' +
      '<div class="cap-wrap">' +
        '<div class="sb-label-row"><span>Capacidade ' + state.year + '</span><span class="mono" style="color:#e2e8f0">' + studentsYear.length.toLocaleString("pt-BR") + ' / 5.000</span></div>' +
        '<div class="cap-bar"><div class="cap-fill ' + (studentsYear.length >= MAX_STUDENTS_PER_YEAR ? "full" : capPct >= 85 ? "warn" : "") + '" style="width:' + Math.max(studentsYear.length ? 2 : 0, capPct) + '%"></div></div>' +
      '</div>';

    var prevClasses = idx.classesByYear[state.year - 1] || [];
    var sbHtml =
      '<div class="nav-item ' + (state.classId === "all" ? "active" : "") + '">' +
        '<button type="button" class="nav-main" data-class="all"><div class="nav-title">Todas as turmas</div></button>' +
        '<span class="mono" style="font-size:12px;color:#94a3b8">' + studentsYear.length + '</span>' +
      '</div>' +
      '<div class="sb-label-row" style="margin:14px 6px 8px"><span>Turmas de ' + state.year + '</span><button type="button" class="sb-small-btn" data-action="new-class">+ Nova turma</button></div>';

    if (!classesYear.length) {
      sbHtml += '<div style="padding:10px;border:1px solid #1e293b;border-radius:8px;font-size:12px;color:#94a3b8">' +
        'Nenhuma turma criada em ' + state.year + '.' +
        (prevClasses.length ? '<button type="button" class="sb-btn" data-action="copy-prev-classes" style="margin-top:8px;font-size:12px">Copiar turmas de ' + (state.year - 1) + '</button>' : '') +
      '</div>';
    } else {
      for (var i = 0; i < classesYear.length; i++) {
        var cls = classesYear[i];
        var cnt = counts[cls.id] || 0;
        if (state.confirmDeleteClassId === cls.id) {
          sbHtml += '<div style="padding:10px;border:1px solid #991b1b;background:#450a0a;border-radius:8px;margin-bottom:6px;font-size:12px">' +
            '<div>Excluir ' + esc(cls.name) + ' e ' + cnt + ' aluno(s)?</div>' +
            '<div style="margin-top:8px;display:flex;gap:8px">' +
              '<button type="button" class="btn btn-danger btn-sm" data-confirm-del-class="' + esc(cls.id) + '">Excluir</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" data-action="cancel-del-class">Cancelar</button>' +
            '</div></div>';
        } else {
          sbHtml += '<div class="nav-item ' + (state.classId === cls.id ? "active" : "") + '">' +
            '<button type="button" class="nav-main" data-class="' + esc(cls.id) + '">' +
              '<div class="nav-title" style="display:flex;align-items:center;gap:7px">' +
                (cls.color ? '<span class="color-dot" style="background:' + cls.color + '"></span>' : '') +
                '<span style="overflow:hidden;text-overflow:ellipsis">' + esc(cls.name) + '</span>' +
              '</div>' +
              '<div class="nav-sub">' + esc(cls.shift) + '</div>' +
            '</button>' +
            '<div class="nav-actions">' +
              '<button type="button" class="nav-icon-btn" data-edit-class="' + esc(cls.id) + '">Editar</button>' +
              '<button type="button" class="nav-icon-btn del" data-ask-del-class="' + esc(cls.id) + '">×</button>' +
              '<span class="mono" style="font-size:12px;color:#94a3b8;padding-left:4px">' + cnt + '</span>' +
            '</div></div>';
        }
      }
    }
    document.getElementById("sb-classes-box").innerHTML = sbHtml;

    document.getElementById("topbar-breadcrumb").innerHTML =
      '<span class="bc-muted">Secretaria</span><span class="bc-sep">/</span>' +
      '<span class="bc-muted mono">' + state.year + '</span><span class="bc-sep">/</span>' +
      '<h1 class="bc-title">' +
        (selectedClass && selectedClass.color ? '<span class="color-dot" style="width:11px;height:11px;background:' + selectedClass.color + '"></span>' : '') +
        '<span>' + esc(selectedClass ? selectedClass.name + " · " + selectedClass.shift : "Todas as turmas") + '</span>' +
      '</h1>';
  }

  function renderContentOnly() {
    var classesYear = idx.classesByYear[state.year] || [];
    var studentsYear = idx.studentsByYear[state.year] || [];
    var selectedClass = state.classId === "all" ? null : idx.classMap[state.classId];

    // Sync active buttons in toolbar
    var fBtns = document.querySelectorAll("#filter-group [data-filter]");
    for (var fi = 0; fi < fBtns.length; fi++) {
      fBtns[fi].classList.toggle("active", fBtns[fi].getAttribute("data-filter") === state.filter);
    }
    var vBtns = document.querySelectorAll("#view-group [data-view]");
    for (var vi = 0; vi < vBtns.length; vi++) {
      vBtns[vi].classList.toggle("active", vBtns[vi].getAttribute("data-view") === state.view);
    }

    lastRosterInScope = state.classId === "all"
      ? buildAllClassesRoster(state.year)
      : buildClassRoster(state.classId, state.year, studentsYear);

    // KPIs (count active students only)
    var total = 0, complete = 0, pending = 0, afterMayCount = 0, esp = 0, ppCount = 0, trf = 0, dei = 0;
    for (var k = 0; k < lastRosterInScope.length; k++) {
      var r = lastRosterInScope[k];
      if (r.isCut) continue;
      var st = r.student;
      total++;
      if (getProgress(st).isComplete) complete++; else pending++;
      if (requiresBoletim(st.enrolledAt)) afterMayCount++;
      if (st.status.suportePedagogico.active) esp++;
      if (st.status.progressaoParcial.active) ppCount++;
      if (st.status.transferido.active) trf++;
      if (st.status.deixouDeFrequentar.active) dei++;
    }
    var rate = total ? Math.round((complete / total) * 100) : 0;

    document.getElementById("kpi-strip").innerHTML =
      '<div class="kpi"><div class="kpi-label">' + (selectedClass ? "Ativos na turma" : "Alunos em " + state.year) + '</div><div class="kpi-val">' + total.toLocaleString("pt-BR") + (!selectedClass ? '<span class="kpi-sub">/ 5.000</span>' : '') + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Doc. completa</div><div class="kpi-val text-green">' + complete + '<span class="kpi-sub">(' + rate + '%)</span></div></div>' +
      '<div class="kpi"><div class="kpi-label">Com pendências</div><div class="kpi-val text-amber">' + pending + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Maio+ (Boletim)</div><div class="kpi-val">' + afterMayCount + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Suporte Pedagógico</div><div class="kpi-val text-blue">' + esp + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Progressão Parcial</div><div class="kpi-val text-violet">' + ppCount + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Transf. / Abandono</div><div class="kpi-val">' + trf + ' / ' + dei + '</div></div>';

    var contentEl = document.getElementById("content-area");
    var prevClasses = idx.classesByYear[state.year - 1] || [];

    if (!classesYear.length) {
      contentEl.innerHTML =
        '<div class="card empty-box">' +
          '<h2 style="margin:0 0 8px;font-size:16px">Ano letivo ' + state.year + ' pronto para iniciar</h2>' +
          '<p style="margin:0 auto 18px;max-width:440px;color:#64748b">Crie suas turmas de ' + state.year + ' (ex.: 601 Manhã, 604 Tarde). Cada ano comporta até 5.000 alunos.</p>' +
          '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
            (prevClasses.length ? '<button type="button" class="btn btn-secondary" data-action="copy-prev-classes">Copiar turmas de ' + (state.year - 1) + '</button>' : '') +
            '<button type="button" class="btn btn-primary" data-action="new-class">+ Criar primeira turma</button>' +
          '</div></div>';
      return;
    }

    // Filter + Sort
    var q = state.search.trim().toLowerCase();
    var filtered = [];
    for (var i = 0; i < lastRosterInScope.length; i++) {
      var item = lastRosterInScope[i];
      var s = item.student;
      if (q) {
        var cObj = idx.classMap[s.classId];
        var cName = cObj ? cObj.name.toLowerCase() : "";
        var dest = (s.status.transferido.destination || "").toLowerCase();
        var pSubj = (s.status.progressaoParcial.subjects || "").toLowerCase();
        var numStr = item.diaryNumber != null ? String(item.diaryNumber) : "";
        if (s.name.toLowerCase().indexOf(q) === -1 && cName.indexOf(q) === -1 && dest.indexOf(q) === -1 && pSubj.indexOf(q) === -1 && numStr !== q) continue;
      }
      if (state.filter === "pending" && getProgress(s).isComplete) continue;
      if (state.filter === "complete" && !getProgress(s).isComplete) continue;
      if (state.filter === "afterMay" && !requiresBoletim(s.enrolledAt)) continue;
      if (state.filter === "suportePedagogico" && !s.status.suportePedagogico.active) continue;
      if (state.filter === "progressaoParcial" && !s.status.progressaoParcial.active) continue;
      if (state.filter === "transferido" && !s.status.transferido.active) continue;
      if (state.filter === "deixouDeFrequentar" && !s.status.deixouDeFrequentar.active) continue;
      filtered.push(item);
    }

    filtered.sort(function (a, b) {
      if (state.sort === "nameAsc") return cmpNames(a.student.name, b.student.name);
      if (state.sort === "nameDesc") return cmpNames(b.student.name, a.student.name);
      if (state.sort === "diaryNumber") {
        var na = a.diaryNumber != null ? a.diaryNumber : 999999;
        var nb = b.diaryNumber != null ? b.diaryNumber : 999999;
        return na !== nb ? na - nb : cmpNames(a.student.name, b.student.name);
      }
      if (state.sort === "enrolledDesc") return String(b.student.enrolledAt).localeCompare(String(a.student.enrolledAt));
      var diff = getProgress(b.student).pending - getProgress(a.student).pending;
      return diff !== 0 ? diff : cmpNames(a.student.name, b.student.name);
    });

    if (!filtered.length) {
      contentEl.innerHTML =
        '<div class="card empty-box">' +
          '<h2 style="margin:0 0 8px;font-size:16px">' + (lastRosterInScope.length ? "Nenhum aluno encontrado neste filtro" : "Nenhum aluno cadastrado ainda") + '</h2>' +
          '<p style="margin:0 auto 18px;max-width:440px;color:var(--ink-3)">' + (lastRosterInScope.length ? "Limpe a busca ou mude o filtro para Todos." : "Cadastre um aluno individualmente ou cole uma lista inteira no cadastro em lote.") + '</p>' +
          '<button type="button" class="btn btn-primary" data-action="new-student">+ Cadastrar aluno</button>' +
        '</div>';
      return;
    }

    var totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    var startIdx = (state.page - 1) * state.pageSize;
    var pageItems = filtered.slice(startIdx, startIdx + state.pageSize);

    if (!pageItems.some(function (x) { return x.key === state.rosterKey; })) {
      state.rosterKey = pageItems[0].key;
    }
    var selectedItem = null;
    for (var pi = 0; pi < pageItems.length; pi++) {
      if (pageItems[pi].key === state.rosterKey) { selectedItem = pageItems[pi]; break; }
    }

    if (state.view === "spreadsheet") {
      contentEl.innerHTML = renderSpreadsheet(pageItems, state.classId === "all") +
        (filtered.length > state.pageSize ? '<div class="card" style="margin-top:12px">' + renderPager(filtered.length, startIdx, pageItems.length, totalPages) + '</div>' : '');
    } else {
      var listChunks = [];
      for (var li = 0; li < pageItems.length; li++) {
        var it = pageItems[li];
        var st2 = it.student;
        var active = it.key === state.rosterKey;
        var c2 = idx.classMap[st2.classId];
        var p2 = getProgress(st2);
        var am = requiresBoletim(st2.enrolledAt);
        var nc2 = (!it.isCut && st2.nameColor) ? st2.nameColor : "";
        var avStyle = (!it.isCut && nc2) ? (active ? ' style="background:' + nc2 + ';color:#fff"' : ' style="background:' + hexAlpha(nc2, 0.16) + ';color:' + nc2 + '"') : '';
        var occ = [];
        if (st2.status.suportePedagogico.active) occ.push("Suporte Pedagógico");
        if (st2.status.progressaoParcial.active) occ.push(st2.status.progressaoParcial.subjects ? "Prog. Parcial · " + st2.status.progressaoParcial.subjects : "Progressão Parcial");
        if (st2.status.transferido.active) occ.push(st2.status.transferido.destination ? "Transf. · " + st2.status.transferido.destination : "Transferido");
        if (st2.status.deixouDeFrequentar.active) occ.push("Deixou de Frequentar");

        listChunks.push(
          '<button type="button" class="student-row ' + (active ? "active " : "") + (it.isCut ? "cut" : "") + '" data-select-key="' + esc(it.key) + '">' +
            '<div class="row-left">' +
              '<span class="avatar"' + avStyle + '>' + (it.diaryNumber != null ? '<span class="mono">' + it.diaryNumber + '</span>' : esc(getInitials(st2.name))) + '</span>' +
              '<div style="min-width:0;flex:1">' +
                '<div class="row-name ' + (it.isCut ? "cut-name" : "") + '"' + (nc2 ? ' style="color:' + nc2 + '"' : '') + '>' + (it.diaryNumber != null ? it.diaryNumber + ' - ' : '') + esc(st2.name) + '</div>' +
                (it.isCut
                  ? '<div class="row-meta text-red">Cortado da turma em <span class="mono">' + fmtDateBR(it.cutAt) + '</span>' + (it.movedToClassName ? ' · Foi para ' + esc(it.movedToClassName) : '') + '</div>'
                  : '<div class="row-meta">' +
                      (state.classId === "all" && c2 ? (c2.color ? '<span class="color-dot" style="background:' + c2.color + ';margin-right:4px;vertical-align:middle"></span>' : '') + '<strong style="color:var(--ink-2)">' + esc(c2.name) + '</strong> · ' : '') +
                      'Matrícula <span class="mono" style="color:var(--ink-2)">' + fmtDateBR(st2.enrolledAt) + '</span>' +
                      (it.transferredFromClassName ? ' · <span class="text-blue" style="font-weight:600">Incluído em ' + fmtDateBR(it.joinedAt) + '</span>' : '') +
                      (am ? ' · <span class="text-amber" style="font-weight:600">Boletim escolar</span>' : '') +
                    '</div>' +
                    (occ.length ? '<div class="row-occ">' + esc(occ.join(" · ")) + '</div>' : '')) +
              '</div>' +
            '</div>' +
            (!it.isCut
              ? '<div class="row-prog">' +
                  '<div class="mono ' + (p2.isComplete ? "text-green" : "") + '" style="font-size:12px;font-weight:700">' + p2.delivered + '/' + p2.total + '</div>' +
                  '<div class="mini-bar"><div class="mini-fill ' + (p2.isComplete ? "done" : "") + '" style="width:' + p2.percent + '%"></div></div>' +
                '</div>'
              : '') +
          '</button>'
        );
      }

      contentEl.innerHTML =
        '<div class="split">' +
          '<div class="card">' +
            '<div class="card-head"><span>Listagem (' + filtered.length + ')</span><span>Numeração ativa após 15/02</span></div>' +
            '<div>' + listChunks.join("") + '</div>' +
            renderPager(filtered.length, startIdx, pageItems.length, totalPages) +
          '</div>' +
          '<div class="detail-sticky" id="detail-slot">' + renderDetail(selectedItem, classesYear.length >= 2) + '</div>' +
        '</div>';
    }
  }

  function renderPager(total, startIdx, count, totalPages) {
    return '<div class="pager no-print">' +
      '<div style="display:flex;align-items:center;gap:12px">' +
        '<span>Exibindo <strong class="mono">' + (startIdx + 1) + '–' + (startIdx + count) + '</strong> de <strong class="mono">' + total + '</strong></span>' +
        '<select id="pagesize-select" class="select-input">' +
          '<option value="25"' + (state.pageSize === 25 ? " selected" : "") + '>25 / pág.</option>' +
          '<option value="50"' + (state.pageSize === 50 ? " selected" : "") + '>50 / pág.</option>' +
          '<option value="100"' + (state.pageSize === 100 ? " selected" : "") + '>100 / pág.</option>' +
        '</select>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:6px">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="page-prev"' + (state.page <= 1 ? " disabled" : "") + '>Anterior</button>' +
        '<span class="mono" style="padding:0 6px">' + state.page + ' / ' + totalPages + '</span>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="page-next"' + (state.page >= totalPages ? " disabled" : "") + '>Próxima</button>' +
      '</div>' +
    '</div>';
  }

  function renderSaveStatus() {
    var el = document.getElementById("save-status-pill");
    if (!el) return;
    if (state.saveStatus === "error") {
      el.innerHTML = '<span style="color:var(--red);font-weight:700">Erro ao salvar</span>';
    } else if (state.saveStatus === "saving") {
      el.innerHTML = '<span style="color:var(--ink-3)">Salvando...</span>';
    } else if (state.lastSavedAt) {
      el.innerHTML = '<span style="color:var(--green);font-weight:600">Salvo às <span class="mono">' + fmtTimeHM(state.lastSavedAt) + '</span></span>';
    } else {
      el.innerHTML = "";
    }
  }

  function countOrphanStudents() {
    var cnt = 0;
    for (var i = 0; i < state.db.students.length; i++) {
      if (!idx.classMap[state.db.students[i].classId]) cnt++;
    }
    return cnt;
  }

  function renderSystemBanners() {
    var box = document.getElementById("system-banners");
    if (!box) return;
    var chunks = [];
    if (state.saveError) {
      chunks.push(
        '<div class="notice red" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
          '<span><strong>Falha ao salvar:</strong> ' + esc(state.saveError) + '</span>' +
          '<div style="display:flex;gap:8px">' +
            '<button type="button" class="btn btn-danger btn-sm" data-action="retry-save">Tentar salvar novamente</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="exp-json">Baixar backup (.json)</button>' +
          '</div>' +
        '</div>'
      );
    }
    var orphans = countOrphanStudents();
    if (orphans > 0) {
      chunks.push(
        '<div class="notice amber" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
          '<span><strong>' + orphans + ' aluno(s) sem turma vinculada</strong> (a turma original não existe mais).</span>' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="recover-orphans">Recuperar em "Turma recuperada"</button>' +
        '</div>'
      );
    }
    if (state.systemWarnings && state.systemWarnings.length) {
      chunks.push(
        '<div class="notice amber" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
          '<span>' + esc(state.systemWarnings.join(" ")) + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="dismiss-warnings">Entendi</button>' +
        '</div>'
      );
    }
    if (state.appNotice) {
      chunks.push(
        '<div class="notice ' + state.appNotice.type + '" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
          '<span>' + esc(state.appNotice.text) + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="dismiss-app-notice">Fechar</button>' +
        '</div>'
      );
    }
    box.innerHTML = chunks.join("");
  }

  function renderDetail(item, canTransferClass) {
    if (!item) {
      return '<div class="card empty-box"><strong>Selecione um estudante</strong></div>';
    }
    var s = item.student;
    var rowClass = idx.classMap[item.classId];
    var currentClass = idx.classMap[s.classId];
    var isCut = Boolean(item.isCut);
    var p = getProgress(s);
    var docs = applicableDocs(s);
    var afterMay = requiresBoletim(s.enrolledAt);
    var sCol = (!isCut && s.nameColor) ? s.nameColor : "";
    var disAttr = isCut ? ' disabled style="opacity:.55;cursor:not-allowed"' : '';
    var showPendingTransfer = !isCut && !s.status.transferido.active && state.pendingTransferStudentId === s.id;

    return '<div class="card">' +
      '<div class="detail-head">' +
        '<div class="detail-top">' +
          '<div style="display:flex;gap:12px;align-items:flex-start;min-width:0">' +
            '<div class="detail-avatar"' + (isCut ? ' style="background:#94a3b8"' : (sCol ? ' style="background:' + sCol + '"' : '')) + '>' + (item.diaryNumber != null ? '<span class="mono">' + item.diaryNumber + '</span>' : esc(getInitials(s.name))) + '</div>' +
            '<div style="min-width:0">' +
              '<h2 class="detail-name ' + (isCut ? "cut-name" : "") + '"' + (sCol ? ' style="color:' + sCol + '"' : '') + '>' + (item.diaryNumber != null ? item.diaryNumber + ' - ' : '') + esc(s.name) + '</h2>' +
              '<div class="row-meta">' +
                (isCut ? '<span>Turma (registro cortado): </span>' : '') +
                (rowClass && rowClass.color ? '<span class="color-dot" style="background:' + rowClass.color + ';margin-right:4px;vertical-align:middle"></span>' : '') +
                '<strong style="color:var(--ink)">' + esc(rowClass ? rowClass.name + " (" + rowClass.shift + ")" : "Sem turma") + '</strong> · ' +
                '<span class="mono">Ano ' + s.schoolYear + '</span> · ' +
                'Matrícula <strong class="mono" style="color:var(--ink)">' + fmtDateBR(s.enrolledAt) + '</strong>' +
              '</div>' +
              (isCut
                ? '<div class="notice red" style="margin:8px 0 0"><strong>Cortado desta turma em ' + fmtDateBR(item.cutAt) + '</strong>' + (item.movedToClassName ? ' · Transferido para ' + esc(item.movedToClassName) : (currentClass ? ' · Turma atual: ' + esc(currentClass.name + " (" + currentClass.shift + ")") : '')) + '<div style="margin-top:4px;font-size:11px">Registro histórico (somente leitura). Para editar este aluno, abra-o na turma atual.</div></div>'
                : (s.transferredFromClassName
                    ? '<div class="notice blue" style="margin:8px 0 0"><strong>Incluído nesta turma em ' + fmtDateBR(s.classJoinedAt) + '</strong> · Veio de ' + esc(s.transferredFromClassName) + '</div>'
                    : '')) +
            '</div>' +
          '</div>' +
          (!isCut
            ? '<div class="no-print" style="display:flex;gap:6px;flex-shrink:0">' +
                '<button type="button" class="btn btn-secondary btn-sm" data-edit-student="' + esc(s.id) + '">Editar</button>' +
                (state.confirmDeleteStudentId === s.id
                  ? '<button type="button" class="btn btn-danger btn-sm" data-confirm-del-student="' + esc(s.id) + '">Excluir ' + esc(s.name.split(" ")[0]) + '</button><button type="button" class="btn btn-secondary btn-sm" data-action="cancel-del-student">Não</button>'
                  : '<button type="button" class="btn btn-secondary btn-sm" data-ask-del-student="' + esc(s.id) + '" style="color:var(--red)">Excluir</button>') +
              '</div>'
            : '') +
        '</div>' +
        (!isCut && state.confirmDeleteStudentId === s.id
          ? '<div class="notice red no-print" style="margin:10px 0 0">Confirma excluir permanentemente o aluno <strong>' + esc(s.name) + '</strong>? O número do diário dele não será reutilizado.</div>'
          : '') +
        (!isCut
          ? '<div class="no-print" style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
              '<button type="button" class="btn btn-soft-blue btn-sm" data-transfer-class="' + esc(s.id) + '"' + (!canTransferClass ? ' disabled title="Crie ao menos 2 turmas no ano"' : '') + '>⇄ Transferir de turma</button>' +
              '<div class="swatch-row"><span style="font-size:11px;color:var(--ink-3)">Cor do nome:</span>' +
                ENTITY_COLORS.map(function (c) {
                  var sel = (s.nameColor || "") === c.hex;
                  return '<button type="button" class="swatch' + (sel ? ' active' : '') + '" data-set-student-color="' + esc(s.id) + '|' + c.hex + '" title="' + c.label + '" style="background:' + (c.hex || '#cbd5e1') + ';color:' + (c.hex ? '#fff' : '#334155') + '">' + (c.hex ? (sel ? '✓' : '') : 'A') + '</button>';
                }).join("") +
              '</div>' +
            '</div>'
          : '') +
        '<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">' +
          '<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px">' +
            '<span style="color:var(--ink-2);font-weight:600">Docs obrigatórios' + (afterMay ? " · Boletim obrigatório (Maio+)" : "") + '</span>' +
            '<span class="mono ' + (p.isComplete ? "text-green" : "") + '" style="font-weight:700">' + p.delivered + ' de ' + p.total + ' (' + p.percent + '%)</span>' +
          '</div>' +
          '<div class="mini-bar" style="height:6px;margin-top:0"><div class="mini-fill ' + (p.isComplete ? "done" : "") + '" style="width:' + p.percent + '%"></div></div>' +
        '</div>' +
      '</div>' +

      '<div class="detail-sec">' +
        '<h3 class="sec-title">Documentação do aluno</h3>' +
        '<p class="sec-sub">' + (isCut ? 'Visualização somente leitura de registro cortado.' : 'Clique na caixinha para registrar entrega com dia e hora. A <strong>Foto 3x4</strong> é opcional e não gera pendência.') + '</p>' +
        docs.map(function (doc) {
          var rec = s.documents[doc.key] || { delivered: false, deliveredAt: null };
          var clsRow = rec.delivered ? "done" : (doc.afterMayOnly ? "boletim" : "");
          return '<button type="button" class="check-row ' + clsRow + '" data-toggle-doc="' + esc(s.id) + '|' + doc.key + '"' + disAttr + '>' +
            '<div class="check-left">' +
              '<span class="box ' + (rec.delivered ? "checked-green" : "") + '">' + (rec.delivered ? "✓" : "") + '</span>' +
              '<div>' +
                '<div class="check-title">' + esc(doc.label) + (doc.optional ? ' <span style="font-weight:400;color:#64748b;font-size:12px">(Opcional)</span>' : '') + '</div>' +
                (doc.afterMayOnly ? '<div class="check-hint text-amber">Documento obrigatório · Matrícula a partir de maio</div>' : '') +
                (doc.optional && !rec.delivered ? '<div class="check-hint">Não gera pendência documental</div>' : '') +
              '</div>' +
            '</div>' +
            '<div class="check-right">' +
              (rec.delivered
                ? '<div class="check-status text-green">Entregue</div><div class="check-time mono">' + fmtDateTimeBR(rec.deliveredAt) + '</div>'
                : '<span class="check-hint">' + (doc.optional ? "Opcional" : "Pendente") + '</span>') +
            '</div>' +
          '</button>';
        }).join("") +
      '</div>' +

      '<div class="detail-sec">' +
        '<h3 class="sec-title">Situação e ocorrências</h3>' +
        '<p class="sec-sub">' + (isCut ? 'Ocorrências em modo somente leitura para registro cortado.' : 'Cada clique registra a marcação com data e horário.') + '</p>' +

        '<button type="button" class="check-row ' + (s.status.suportePedagogico.active ? "blue-on" : "") + '" data-toggle-status="' + esc(s.id) + '|suportePedagogico"' + disAttr + '>' +
          '<div class="check-left">' +
            '<span class="box ' + (s.status.suportePedagogico.active ? "checked-blue" : "") + '">' + (s.status.suportePedagogico.active ? "✓" : "") + '</span>' +
            '<div><div class="check-title">Aluno que Necessita de Suporte Pedagógico</div><div class="check-hint">Aluno que necessita de suporte pedagógico</div></div>' +
          '</div>' +
          '<div class="check-right">' +
            (s.status.suportePedagogico.active
              ? '<div class="check-status text-blue">Registrado</div><div class="check-time mono">' + fmtDateTimeBR(s.status.suportePedagogico.recordedAt) + '</div>'
              : '<span class="check-hint">Não marcado</span>') +
          '</div>' +
        '</button>' +

        '<div class="prog-box ' + (s.status.progressaoParcial.active ? "active" : "") + '">' +
          '<button type="button" class="check-row" data-toggle-status="' + esc(s.id) + '|progressaoParcial"' + disAttr + '>' +
            '<div class="check-left">' +
              '<span class="box ' + (s.status.progressaoParcial.active ? "checked-violet" : "") + '">' + (s.status.progressaoParcial.active ? "✓" : "") + '</span>' +
              '<div><div class="check-title">Progressão Parcial</div><div class="check-hint">Permite informar a(s) disciplina(s) em progressão parcial</div></div>' +
            '</div>' +
            '<div class="check-right">' +
              (s.status.progressaoParcial.active
                ? '<div class="check-status text-violet">Registrado</div><div class="check-time mono">' + fmtDateTimeBR(s.status.progressaoParcial.recordedAt) + '</div>'
                : '<span class="check-hint">Não marcado</span>') +
            '</div>' +
          '</button>' +
          (s.status.progressaoParcial.active
            ? '<form class="prog-subj-form" data-prog-form="' + esc(s.id) + '">' +
                '<label for="prog-subj-input" style="font-size:12px;font-weight:600;color:#334155">Disciplina(s) em Progressão Parcial</label>' +
                '<div class="dest-row">' +
                  '<input id="prog-subj-input" type="text" class="field-input" value="' + esc(s.status.progressaoParcial.subjects || "") + '" placeholder="Ex.: Matemática, Língua Portuguesa"' + (isCut ? ' disabled' : '') + ' />' +
                  (!isCut ? '<button type="submit" class="btn btn-sm" style="background:var(--violet);color:#fff">Salvar disciplinas</button>' : '') +
                '</div>' +
              '</form>'
            : '') +
        '</div>' +

        '<div class="transfer-box ' + (s.status.transferido.active || showPendingTransfer ? "active" : "") + '">' +
          '<button type="button" class="check-row" data-toggle-status="' + esc(s.id) + '|transferido"' + disAttr + '>' +
            '<div class="check-left">' +
              '<span class="box ' + (s.status.transferido.active ? "checked-amber" : "") + '">' + (s.status.transferido.active ? "✓" : "") + '</span>' +
              '<div><div class="check-title">Transferido (outra escola)</div><div class="check-hint">Exige informar a escola/cidade de destino</div></div>' +
            '</div>' +
            '<div class="check-right">' +
              (s.status.transferido.active
                ? '<div class="check-status text-amber">Registrado</div><div class="check-time mono">' + fmtDateTimeBR(s.status.transferido.recordedAt) + '</div>'
                : '<span class="check-hint">Não marcado</span>') +
            '</div>' +
          '</button>' +
          (s.status.transferido.active || showPendingTransfer
            ? '<form class="transfer-dest-form" data-dest-form="' + esc(s.id) + '">' +
                '<label for="transfer-dest-input" style="font-size:12px;font-weight:600;color:#334155">Para onde o estudante foi? (Escola / Cidade — obrigatório)</label>' +
                '<div class="dest-row">' +
                  '<input id="transfer-dest-input" type="text" class="field-input" value="' + esc(showPendingTransfer ? state.pendingTransferDest : (s.status.transferido.destination || "")) + '" placeholder="Ex.: E.E. Machado de Assis — Campinas/SP"' + (isCut ? ' disabled' : '') + ' />' +
                  (!isCut ? '<button type="submit" class="btn btn-primary btn-sm">' + (showPendingTransfer ? 'Confirmar transferência' : 'Salvar destino') + '</button>' : '') +
                  (showPendingTransfer ? '<button type="button" class="btn btn-secondary btn-sm" data-action="cancel-pending-transfer">Cancelar</button>' : '') +
                '</div>' +
                (state.pendingTransferError && (showPendingTransfer || s.status.transferido.active)
                  ? '<div style="margin-top:6px;font-size:12px;color:var(--red);font-weight:600">' + esc(state.pendingTransferError) + '</div>'
                  : '') +
              '</form>'
            : '') +
        '</div>' +

        '<button type="button" class="check-row ' + (s.status.deixouDeFrequentar.active ? "red-on" : "") + '" data-toggle-status="' + esc(s.id) + '|deixouDeFrequentar"' + disAttr + '>' +
          '<div class="check-left">' +
            '<span class="box ' + (s.status.deixouDeFrequentar.active ? "checked-red" : "") + '">' + (s.status.deixouDeFrequentar.active ? "✓" : "") + '</span>' +
            '<div><div class="check-title">Deixou de Frequentar</div><div class="check-hint">Registro de abandono ou ausência contínua (desmarca Transferido)</div></div>' +
          '</div>' +
          '<div class="check-right">' +
            (s.status.deixouDeFrequentar.active
              ? '<div class="check-status text-red">Registrado</div><div class="check-time mono">' + fmtDateTimeBR(s.status.deixouDeFrequentar.recordedAt) + '</div>'
              : '<span class="check-hint">Não marcado</span>') +
          '</div>' +
        '</button>' +
      '</div>' +

      '<div class="history-wrap">' +
        '<div style="display:flex;justify-content:space-between;font-size:12px;font-weight:600;color:#475569"><span>Histórico de movimentações</span><span class="mono">' + s.history.length + ' registro(s)</span></div>' +
        '<ul class="history-list">' +
          s.history.slice(0, 15).map(function (ev) {
            return '<li class="history-item"><span>' + esc(ev.action) + '</span><span class="mono" style="color:#64748b;white-space:nowrap">' + fmtDateTimeBR(ev.timestamp) + '</span></li>';
          }).join("") +
        '</ul>' +
      '</div>' +
    '</div>';
  }

  function renderSpreadsheet(items, showClassCol) {
    var html = '<div class="card"><div class="sheet-wrap"><table class="sheet"><thead><tr>' +
      '<th>Nº</th><th class="name-col">Aluno</th>' +
      (showClassCol ? '<th>Turma</th>' : '') +
      '<th>Matrícula</th>' +
      ALL_DOCS.map(function (d) { return '<th class="' + (d.afterMayOnly ? "amber-col" : "") + '">' + esc(d.shortLabel) + '</th>'; }).join("") +
      '<th>Suporte Pedagógico</th><th>Progressão Parcial</th><th>Transferido</th><th>Deixou freq.</th>' +
    '</tr></thead><tbody>';

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var s = it.student;
      var cls = idx.classMap[it.classId];
      var afterMay = requiresBoletim(s.enrolledAt);
      var sCol2 = (!it.isCut && s.nameColor) ? s.nameColor : "";
      var disC = it.isCut ? ' disabled style="opacity:.45;cursor:not-allowed"' : '';
      html += '<tr class="' + (it.isCut ? "cut-row" : "") + '">' +
        '<td class="mono" style="font-weight:700">' + (it.diaryNumber != null ? it.diaryNumber : "—") + '</td>' +
        '<td class="name-col"><button type="button" style="border:0;background:transparent;font-weight:600;color:' + (sCol2 || 'var(--ink)') + ';text-align:left;padding:0" class="' + (it.isCut ? "cut-name" : "") + '" data-open-from-sheet="' + esc(it.key) + '">' + esc(s.name) + '</button>' +
          (it.isCut ? '<div style="font-size:11px;color:var(--red)">Cortado em ' + fmtDateBR(it.cutAt) + (it.movedToClassName ? ' → ' + esc(it.movedToClassName) : '') + ' (somente leitura)</div>' : (it.transferredFromClassName ? '<div style="font-size:11px;color:var(--blue)">Incluído em ' + fmtDateBR(it.joinedAt) + '</div>' : '')) +
        '</td>' +
        (showClassCol ? '<td style="white-space:nowrap;color:var(--ink-2)">' + (cls && cls.color ? '<span class="color-dot" style="background:' + cls.color + ';margin-right:4px;vertical-align:middle"></span>' : '') + esc(cls ? cls.name : "—") + '</td>' : '') +
        '<td class="mono" style="white-space:nowrap">' + fmtDateBR(s.enrolledAt) + '</td>';

      for (var d = 0; d < ALL_DOCS.length; d++) {
        var doc = ALL_DOCS[d];
        if (doc.afterMayOnly && !afterMay) {
          html += '<td style="color:#94a3b8;background:#f8fafc">—</td>';
        } else {
          var rec = s.documents[doc.key] || { delivered: false, deliveredAt: null };
          html += '<td class="' + (doc.afterMayOnly ? "amber-col" : "") + '">' +
            '<button type="button" class="cell-btn" data-toggle-doc="' + esc(s.id) + '|' + doc.key + '"' + disC + '>' +
              '<span class="box ' + (rec.delivered ? "checked-green" : "") + '">' + (rec.delivered ? "✓" : "") + '</span>' +
              (rec.delivered ? '<span class="cell-ts mono">' + fmtShortDT(rec.deliveredAt) + '</span>' : '') +
            '</button></td>';
        }
      }

      html += '<td><button type="button" class="cell-btn" data-toggle-status="' + esc(s.id) + '|suportePedagogico"' + disC + '>' +
        '<span class="box ' + (s.status.suportePedagogico.active ? "checked-blue" : "") + '">' + (s.status.suportePedagogico.active ? "✓" : "") + '</span>' +
        (s.status.suportePedagogico.active ? '<span class="cell-ts mono">' + fmtShortDT(s.status.suportePedagogico.recordedAt) + '</span>' : '') +
      '</button></td>';

      html += '<td><div style="display:flex;flex-direction:column;align-items:center;gap:2px">' +
        '<button type="button" class="cell-btn" data-sheet-prog="' + esc(s.id) + '"' + disC + '>' +
          '<span class="box ' + (s.status.progressaoParcial.active ? "checked-violet" : "") + '">' + (s.status.progressaoParcial.active ? "✓" : "") + '</span>' +
          (s.status.progressaoParcial.active ? '<span class="cell-ts mono">' + fmtShortDT(s.status.progressaoParcial.recordedAt) + '</span>' : '') +
        '</button>' +
        (s.status.progressaoParcial.active
          ? '<button type="button" style="border:0;background:transparent;color:var(--violet);font-size:11px;max-width:135px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"' + (it.isCut ? ' disabled' : ' data-edit-prog="' + esc(s.id) + '"') + '>' + esc(s.status.progressaoParcial.subjects || "Informar disciplina(s)") + '</button>'
          : '') +
      '</div></td>';

      html += '<td><div style="display:flex;flex-direction:column;align-items:center;gap:2px">' +
        '<button type="button" class="cell-btn" data-sheet-transfer="' + esc(s.id) + '"' + disC + '>' +
          '<span class="box ' + (s.status.transferido.active ? "checked-amber" : "") + '">' + (s.status.transferido.active ? "✓" : "") + '</span>' +
          (s.status.transferido.active ? '<span class="cell-ts mono">' + fmtShortDT(s.status.transferido.recordedAt) + '</span>' : '') +
        '</button>' +
        (s.status.transferido.active
          ? '<button type="button" style="border:0;background:transparent;color:#b45309;font-size:11px;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"' + (it.isCut ? ' disabled' : ' data-edit-dest="' + esc(s.id) + '"') + '>' + esc(s.status.transferido.destination || "Informar destino") + '</button>'
          : '') +
      '</div></td>';

      html += '<td><button type="button" class="cell-btn" data-toggle-status="' + esc(s.id) + '|deixouDeFrequentar"' + disC + '>' +
        '<span class="box ' + (s.status.deixouDeFrequentar.active ? "checked-red" : "") + '">' + (s.status.deixouDeFrequentar.active ? "✓" : "") + '</span>' +
        (s.status.deixouDeFrequentar.active ? '<span class="cell-ts mono">' + fmtShortDT(s.status.deixouDeFrequentar.recordedAt) + '</span>' : '') +
      '</button></td></tr>';
    }
    html += '</tbody></table></div></div>';
    return html;
  }

  function renderModals() {
    var root = document.getElementById("modal-root");
    var classesYear = idx.classesByYear[state.year] || [];
    var studentsYear = idx.studentsByYear[state.year] || [];

    // Blocking confirmation: invalid year found on load. Nothing is remapped
    // or saved until the user explicitly confirms.
    if (state.pendingInvalidYear && !state.invalidYearCancelled) {
      var iyInfo = state.pendingInvalidYear.info;
      root.innerHTML = '<div class="modal-backdrop"><div class="modal" role="alertdialog" aria-label="Ano letivo inválido">' +
        '<div class="modal-head"><div><h3 class="modal-title">Ano letivo inválido encontrado</h3></div></div>' +
        '<p style="margin:0 0 8px;color:var(--ink-2);line-height:1.5">Ano inválido no arquivo. Anos aceitos: 2027 a 2040. (Encontrado: ' + esc(iyInfo.found.join(", ")) + ')</p>' +
        '<p style="margin:0 0 8px;color:var(--ink-2);line-height:1.5">Foram encontrados ' + (iyInfo.classCount + iyInfo.studentCount) + ' registro(s) com ano fora do intervalo. Quer abrir mesmo assim? Os registros com ano inválido serão mostrados no ano 2027. Nada foi apagado nem alterado até agora.</p>' +
        '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-action="cancel-invalid-year">Cancelar</button><button type="button" class="btn btn-primary" data-action="confirm-invalid-year">Abrir mesmo assim (mostrar em 2027)</button></div>' +
      '</div></div>';
      return;
    }

    // Backup confirmation before deleting: the backup was downloaded on the
    // 1st click; deletion only happens on "Confirmar exclusão" below.
    if (state.pendingDelete) {
      var pd = state.pendingDelete;
      root.innerHTML = '<div class="modal-backdrop"><div class="modal" role="alertdialog" aria-label="Confirmar exclusão">' +
        '<div class="modal-head"><div><h3 class="modal-title">Backup baixado?</h3></div></div>' +
        '<p style="margin:0 0 8px;color:var(--ink-2);line-height:1.5">Backup baixado? Clique em Confirmar exclusão para apagar.</p>' +
        '<p style="margin:0 0 8px;color:var(--ink-2);line-height:1.5"><strong>' + esc(pd.label) + '</strong> — ' + esc(pd.detail) + '</p>' +
        '<p style="margin:0 0 8px;font-size:12px;color:var(--ink-3);line-height:1.5">Arquivo de backup: ' + esc(pd.backupFile) + '. Confira na pasta Downloads antes de confirmar. O navegador não deixa o aplicativo confirmar sozinho se o download terminou — por isso a exclusão só acontece depois deste segundo clique.</p>' +
        '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-action="cancel-pending-delete">Cancelar</button><button type="button" class="btn btn-danger" data-action="confirm-pending-delete">Confirmar exclusão</button></div>' +
      '</div></div>';
      return;
    }

    if (state.modal === "colors") {
      var curApp = state.db.appearance || { themePreset: "secretaria", accentColor: "#1d4ed8" };
      root.innerHTML = '<div class="modal-backdrop"><div class="modal">' +
        '<div class="modal-head"><div><h3 class="modal-title">Aparência e cores do aplicativo</h3><div style="font-size:12px;color:var(--ink-3);margin-top:2px">Escolha o tema da tela e a cor principal. Você também pode escolher a cor de cada turma e de cada aluno.</div></div><button type="button" class="btn btn-secondary btn-sm" data-action="close-modal">×</button></div>' +
        '<div class="field"><label>Tema de fundo</label><div class="theme-grid">' +
          THEMES.map(function (t) {
            return '<button type="button" class="theme-card' + (curApp.themePreset === t.id ? " active" : "") + '" data-pick-theme="' + t.id + '">' +
              '<span class="theme-preview"><span style="width:11px;background:' + t.sidebar + '"></span><span style="flex:1;display:flex;flex-direction:column"><span style="height:10px;background:' + t.accent + '"></span><span style="flex:1;background:' + t.bg + '"></span></span></span>' +
              '<span><strong style="display:block;font-size:13px">' + t.name + '</strong><span style="font-size:11px;color:var(--ink-3)">' + t.desc + '</span></span>' +
            '</button>';
          }).join("") +
        '</div></div>' +
        '<div class="field"><label>Cor de destaque (botões e seleção)</label><div class="swatch-row">' +
          ACCENT_SWATCHES.map(function (hex) {
            var act = curApp.accentColor.toLowerCase() === hex.toLowerCase();
            return '<button type="button" class="swatch' + (act ? ' active' : '') + '" data-pick-accent="' + hex + '" style="width:28px;height:28px;background:' + hex + '">' + (act ? '✓' : '') + '</button>';
          }).join("") +
          '<label style="display:inline-flex;align-items:center;gap:6px;margin:0;padding:4px 10px;border:1px solid var(--border-strong);border-radius:8px;font-size:12px;cursor:pointer;background:var(--surface)"><input type="color" id="custom-accent-picker" value="' + esc(curApp.accentColor) + '" style="width:20px;height:20px;border:0;padding:0;background:transparent;cursor:pointer" /><span>Outra cor</span></label>' +
        '</div></div>' +
        '<div class="modal-foot" style="justify-content:space-between"><button type="button" class="btn btn-secondary btn-sm" data-action="reset-colors">Voltar ao padrão</button><button type="button" class="btn btn-primary" data-action="close-modal">Pronto</button></div>' +
      '</div></div>';
      return;
    }

    if (state.modal === "class") {
      var ec = state.editingClassId ? idx.classMap[state.editingClassId] : null;
      var shifts = ["Manhã", "Tarde", "Integral", "Noite"];
      root.innerHTML = '<div class="modal-backdrop"><div class="modal" style="max-width:400px">' +
        '<div class="modal-head"><h3 class="modal-title">' + (ec ? "Editar turma" : "Nova turma — " + state.year) + '</h3><button type="button" class="btn btn-secondary btn-sm" data-action="close-modal">×</button></div>' +
        '<form id="class-form">' +
          '<div class="field"><label for="m-class-name">Nome da turma</label><input id="m-class-name" class="field-input" required value="' + esc(ec ? ec.name : "") + '" placeholder="Ex.: 601, 604, 1º Ano A" /></div>' +
          '<div class="field"><label for="m-class-shift">Turno</label><select id="m-class-shift" class="field-input">' +
            shifts.map(function (sh) { return '<option value="' + sh + '"' + (ec && ec.shift === sh ? " selected" : "") + '>' + sh + '</option>'; }).join("") +
          '</select></div>' +
          '<div class="field"><label>Cor da turma (identificação visual)</label><div class="swatch-row">' +
            ENTITY_COLORS.map(function (c) {
              var sel = state.classColorDraft === c.hex;
              return '<button type="button" class="swatch' + (sel ? ' active' : '') + '" data-pick-class-color="' + c.hex + '" title="' + c.label + '" style="width:26px;height:26px;background:' + (c.hex || '#cbd5e1') + ';color:' + (c.hex ? '#fff' : '#334155') + '">' + (c.hex ? (sel ? '✓' : '') : '—') + '</button>';
            }).join("") +
          '</div></div>' +
          (state.classFormError ? '<div class="notice red">' + esc(state.classFormError) + '</div>' : '') +
          '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary">' + (ec ? "Salvar" : "Criar turma") + '</button></div>' +
        '</form></div></div>';
      var cn = document.getElementById("m-class-name"); if (cn) cn.focus();
      return;
    }

    if (state.modal === "student") {
      var es = state.editingStudentId ? idx.studentMap[state.editingStudentId] : null;
      var rem = Math.max(0, MAX_STUDENTS_PER_YEAR - studentsYear.length);
      var defClass = es ? es.classId : (state.classId !== "all" ? state.classId : (classesYear[0] ? classesYear[0].id : ""));
      var defDate = es ? es.enrolledAt : defaultDateForYear(state.year);
      root.innerHTML = '<div class="modal-backdrop"><div class="modal">' +
        '<div class="modal-head"><div><h3 class="modal-title">' + (es ? "Editar aluno" : "Cadastrar aluno — Ano " + state.year) + '</h3>' +
        (!es ? '<div style="font-size:12px;color:var(--ink-3);margin-top:2px">Capacidade: <span class="mono">' + studentsYear.length.toLocaleString("pt-BR") + '/5.000</span> (' + rem.toLocaleString("pt-BR") + ' disponíveis)</div>' : '') +
        '</div><button type="button" class="btn btn-secondary btn-sm" data-action="close-modal">×</button></div>' +
        (!es
          ? '<div class="seg-group" style="margin-bottom:14px;display:flex;width:100%">' +
              '<button type="button" class="seg-btn ' + (state.studentModalTab === "single" ? "active" : "") + '" style="flex:1" data-sm-tab="single">Um aluno</button>' +
              '<button type="button" class="seg-btn ' + (state.studentModalTab === "bulk" ? "active" : "") + '" style="flex:1" data-sm-tab="bulk">Em lote (lista)</button>' +
              '<button type="button" class="seg-btn ' + (state.studentModalTab === "file" ? "active" : "") + '" style="flex:1" data-sm-tab="file">Excel / Word / PDF</button>' +
            '</div>'
          : '') +
        '<form id="student-form">' +
          (es || state.studentModalTab === "single"
            ? '<div class="field"><label for="m-student-name">Nome completo do aluno</label><input id="m-student-name" class="field-input" required value="' + esc(es ? es.name : "") + '" placeholder="Ex.: Maria Eduarda Silva" /></div>' +
              '<div class="field"><label>Cor do nome (opcional)</label><div class="swatch-row">' +
                ENTITY_COLORS.map(function (c) {
                  var sel = state.studentColorDraft === c.hex;
                  return '<button type="button" class="swatch' + (sel ? ' active' : '') + '" data-pick-student-color="' + c.hex + '" title="' + c.label + '" style="width:24px;height:24px;background:' + (c.hex || '#cbd5e1') + ';color:' + (c.hex ? '#fff' : '#334155') + '">' + (c.hex ? (sel ? '✓' : '') : 'A') + '</button>';
                }).join("") +
              '</div></div>'
            : state.studentModalTab === "bulk"
              ? '<div class="field"><label for="m-student-bulk">Lista de nomes (um aluno por linha)</label><textarea id="m-student-bulk" class="field-input" rows="5" required placeholder="Cole do Word/Excel (marcadores como • e números são limpos automaticamente)..."></textarea></div>'
              : '<div class="field">' +
                  '<div class="dropzone" style="position:relative;overflow:hidden">' +
                    '<input type="file" id="import-students-file" accept=".xlsx,.xls,.csv,.ods,.docx,.doc,.rtf,.txt,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,text/csv,text/plain" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;z-index:2"' + (state.studentImportLoading ? ' disabled' : '') + ' />' +
                    '<div style="pointer-events:none">' +
                      '<strong>' + (state.studentImportLoading ? "Lendo arquivo e extraindo nomes..." : (state.studentImportMeta ? "Clique para escolher outro arquivo" : "Clique para selecionar um arquivo Excel, Word ou PDF")) + '</strong>' +
                      '<span>Aceita Excel (.xlsx, .xls, .csv), Word (.docx, .doc, .rtf) e PDF (.pdf) — máx. 10 MB, 100% offline.</span>' +
                    '</div>' +
                  '</div>' +
                  (state.studentImportMeta
                    ? '<div class="notice green" style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
                        '<span>' + esc(state.studentImportMeta.sourceLabel) + ': <strong>' + esc(state.studentImportMeta.fileName) + '</strong></span>' +
                        '<strong class="mono">' + state.studentImportText.split(/\\r?\\n/).map(sanitizeName).filter(Boolean).length + ' aluno(s)</strong>' +
                      '</div>' +
                      (state.studentImportMeta.warnings && state.studentImportMeta.warnings.length
                        ? '<div class="notice amber">' + esc(state.studentImportMeta.warnings.join(" ")) + '</div>'
                        : '') +
                      '<label for="m-student-import-review">Revise os nomes extraídos (você pode editar ou remover linhas):</label>' +
                      '<textarea id="m-student-import-review" class="field-input" rows="5">' + esc(state.studentImportText) + '</textarea>'
                    : '') +
                '</div>') +
          '<div class="field-grid">' +
            '<div class="field"><label for="m-student-class">Turma (' + state.year + ')</label><select id="m-student-class" class="field-input"' + (es ? " disabled" : "") + '>' +
              classesYear.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === defClass ? " selected" : "") + '>' + esc(c.name + " (" + c.shift + ")") + '</option>'; }).join("") +
            '</select></div>' +
            '<div class="field"><label for="m-student-date">Dia de matrícula</label><input id="m-student-date" type="date" min="' + state.year + '-01-01" max="' + state.year + '-12-31" class="field-input mono" required value="' + esc(defDate) + '" /></div>' +
          '</div>' +
          '<div id="may-rule-notice" class="notice ' + (requiresBoletim(defDate) ? "amber" : "") + '">' +
            (requiresBoletim(defDate) ? "<strong>Matrícula a partir de maio:</strong> o item <strong>Boletim escolar</strong> é obrigatório (7 obrigatórios + Foto 3x4 opcional)." : "Matrícula até abril: 6 documentos obrigatórios (Protocolo, Certidão, RG, CPF, Comprovante de residência e Histórico Escolar) + Foto 3x4 opcional.") +
            '<br/><span>' + (defDate > state.year + "-02-15" ? "Inclusão após 15/02/" + state.year + ": entra em ordem alfabética na listagem, mas recebe o próximo maior número do diário." : "Inclusão até 15/02/" + state.year + ": sem número até 15/02; depois entra na ordem alfabética.") + '</span>' +
          '</div>' +
          '<div id="student-form-err" class="notice red" style="display:' + (state.studentImportError ? "block" : "none") + '">' + esc(state.studentImportError || "") + '</div>' +
          '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary"' + (state.studentImportLoading ? " disabled" : "") + '>' + (es ? "Salvar alterações" : (state.studentModalTab === "file" ? "Importar alunos" : "Cadastrar")) + '</button></div>' +
        '</form></div></div>';
      var sn = document.getElementById("m-student-name"); if (sn) sn.focus();
      return;
    }

    if (state.modal === "transferClass" && state.transferClassStudentId) {
      var ts = idx.studentMap[state.transferClassStudentId];
      if (!ts) { root.innerHTML = ""; return; }
      var curC = idx.classMap[ts.classId];
      var targets = classesYear.filter(function (c) { return c.id !== ts.classId; });
      var minTd = (ts.classJoinedAt && ts.classJoinedAt > ts.enrolledAt) ? ts.classJoinedAt : ts.enrolledAt;
      var defTd = defaultDateForYear(ts.schoolYear);
      if (minTd && defTd < minTd) defTd = minTd;
      root.innerHTML = '<div class="modal-backdrop"><div class="modal" style="max-width:450px">' +
        '<div class="modal-head"><div><h3 class="modal-title">Transferir aluno de turma</h3><div style="font-size:12px;color:var(--ink-3)">' + esc(ts.name) + '</div></div><button type="button" class="btn btn-secondary btn-sm" data-action="close-modal">×</button></div>' +
        '<form id="transfer-class-form">' +
          '<div class="notice">Turma atual: <strong>' + esc(curC ? curC.name + " (" + curC.shift + ")" : "Sem turma") + '</strong></div>' +
          '<div class="field"><label for="tc-target">Nova turma (' + ts.schoolYear + ')</label><select id="tc-target" class="field-input">' +
            targets.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name + " (" + c.shift + ")") + '</option>'; }).join("") +
          '</select></div>' +
          '<div class="field"><label for="tc-date">Data da transferência</label><input id="tc-date" type="date" min="' + esc(minTd || (ts.schoolYear + "-01-01")) + '" max="' + ts.schoolYear + '-12-31" class="field-input mono" required value="' + esc(defTd) + '" /></div>' +
          (state.transferClassError ? '<div class="notice red">' + esc(state.transferClassError) + '</div>' : '') +
          '<div class="notice blue">Na turma anterior o nome ficará <span style="text-decoration:line-through">cortado</span> com o dia do corte e seu número preservado. Na nova turma o aluno receberá o próximo número disponível.</div>' +
          '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary">Confirmar transferência</button></div>' +
        '</form></div></div>';
      return;
    }

    if (state.modal === "export") {
      var sc = state.classId === "all" ? null : idx.classMap[state.classId];
      var classRosterCount = sc ? buildClassRoster(sc.id, state.year, studentsYear).length : 0;
      root.innerHTML = '<div class="modal-backdrop"><div class="modal">' +
        '<div class="modal-head"><div><h3 class="modal-title">Exportar dados e backup (2027–2040)</h3><div style="font-size:12px;color:var(--ink-3);margin-top:2px">Salva diretamente em PDF, Excel, CSV ou Backup offline.</div></div><button type="button" class="btn btn-secondary btn-sm" data-action="close-modal">×</button></div>' +
        '<div class="seg-group">' +
          (sc ? '<button type="button" class="seg-btn ' + (state.exportScope === "class" ? "active" : "") + '" data-exp-scope="class">' + esc(sc.name) + ' (' + classRosterCount + ')</button>' : '') +
          '<button type="button" class="seg-btn ' + (state.exportScope === "year" ? "active" : "") + '" data-exp-scope="year">Ano ' + state.year + ' (' + studentsYear.length + ')</button>' +
          '<button type="button" class="seg-btn ' + (state.exportScope === "all" ? "active" : "") + '" data-exp-scope="all">Todos 2027–2040 (' + state.db.students.length + ')</button>' +
        '</div>' +
        '<div class="export-grid">' +
          '<button type="button" class="export-card" data-action="exp-pdf"><strong style="color:var(--red)">Salvar PDF (.pdf)</strong><span>Inclui abas exclusivas para Suporte Pedagógico e Progressão Parcial.</span></button>' +
          '<button type="button" class="export-card" data-action="exp-xls"><strong>Planilha Excel (.xls)</strong><span>Inclui abas Geral, Suporte Pedagógico e Progressão Parcial.</span></button>' +
          '<button type="button" class="export-card" data-action="exp-csv"><strong>Arquivo CSV (.csv)</strong><span>Padrão Excel Brasil (ponto e vírgula, UTF-8).</span></button>' +
          '<button type="button" class="export-card" data-action="exp-json"><strong>Backup completo (.json)</strong><span>Salva dados e cores para restaurar em outro PC.</span></button>' +
          '<button type="button" class="export-card" data-action="exp-source"><strong>Código-fonte do aplicativo portátil (.txt)</strong><span>Baixa o código-fonte completo deste aplicativo portátil em um arquivo .txt (sem os nomes dos alunos).</span></button>' +
        '</div>' +
        (state.pendingRestore
          ? '<div class="notice amber" style="margin-top:12px">' +
              '<div style="font-weight:700;margin-bottom:6px">Confirmar restauração de backup</div>' +
              '<div>Você está prestes a substituir os dados atuais (<strong>' + state.db.classes.length + ' turma(s) e ' + state.db.students.length + ' aluno(s)</strong>) pelo arquivo <strong>' + esc(state.pendingRestore.fileName) + '</strong> (<strong>' + state.pendingRestore.db.classes.length + ' turma(s) e ' + state.pendingRestore.db.students.length + ' aluno(s)</strong>). Um backup automático dos dados atuais será baixado antes.</div>' +
              '<div style="display:flex;gap:8px;margin-top:10px">' +
                '<button type="button" class="btn btn-primary btn-sm" data-action="confirm-restore-json">Baixar backup atual e restaurar</button>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-action="cancel-restore-json">Cancelar</button>' +
              '</div>' +
            '</div>'
          : '') +
        (state.confirmClearYear
          ? '<div class="notice red" style="margin-top:12px">' +
              '<div style="font-weight:700;margin-bottom:6px">Confirmar limpeza do ano ' + state.year + '</div>' +
              '<div>Isso removerá todos os <strong>' + studentsYear.length + ' aluno(s)</strong> do ano ' + state.year + '. Um backup automático dos dados atuais será baixado antes de limpar.</div>' +
              '<div style="display:flex;gap:8px;margin-top:10px">' +
                '<button type="button" class="btn btn-danger btn-sm" data-action="confirm-clear-year">Baixar backup e limpar ' + state.year + '</button>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-action="cancel-clear-year">Cancelar</button>' +
              '</div>' +
            '</div>'
          : '') +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--border)">' +
          '<div style="display:flex;gap:6px"><label class="btn btn-secondary btn-sm" style="position:relative;overflow:hidden;cursor:pointer">Restaurar backup<input type="file" id="import-json-input" accept=".json,application/json" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer" /></label><button type="button" class="btn btn-secondary btn-sm" data-action="exp-print">Imprimir</button></div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="clear-year" style="color:var(--red)"' + (!studentsYear.length ? ' disabled' : '') + '>Limpar alunos de ' + state.year + '</button>' +
        '</div>' +
        (state.exportNotice ? '<div class="notice ' + state.exportNotice.type + '" style="margin-top:12px;margin-bottom:0">' + esc(state.exportNotice.text) + '</div>' : '') +
      '</div></div>';
      return;
    }

    if (state.progSubjectsStudentId) {
      var sProg = idx.studentMap[state.progSubjectsStudentId];
      if (!sProg) { root.innerHTML = ""; return; }
      root.innerHTML = '<div class="modal-backdrop"><div class="modal" style="max-width:420px">' +
        '<div class="modal-head"><div><h3 class="modal-title">Disciplina(s) em Progressão Parcial</h3><div style="font-size:12px;color:#64748b">' + esc(sProg.name) + '</div></div><button type="button" class="btn btn-secondary btn-sm" data-action="close-prog-modal">×</button></div>' +
        '<form id="prog-subj-modal-form">' +
          '<div class="field"><label for="pm-subj">Em qual(is) disciplina(s) o aluno está em progressão parcial?</label><input id="pm-subj" class="field-input" value="' + esc(sProg.status.progressaoParcial.subjects || "") + '" placeholder="Ex.: Matemática, Língua Portuguesa" /></div>' +
          '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-action="close-prog-modal">Fechar</button><button type="submit" class="btn" style="background:var(--violet);color:#fff">Salvar disciplinas</button></div>' +
        '</form></div></div>';
      var pmi = document.getElementById("pm-subj"); if (pmi) pmi.focus();
      return;
    }

    if (state.transferDestStudentId) {
      var sDest = idx.studentMap[state.transferDestStudentId];
      if (!sDest) { root.innerHTML = ""; return; }
      root.innerHTML = '<div class="modal-backdrop"><div class="modal" style="max-width:420px">' +
        '<div class="modal-head"><div><h3 class="modal-title">' + (state.transferDestActivatePending ? 'Marcar como Transferido' : 'Destino da transferência') + '</h3><div style="font-size:12px;color:#64748b">' + esc(sDest.name) + '</div></div><button type="button" class="btn btn-secondary btn-sm" data-action="close-dest-modal">×</button></div>' +
        '<form id="transfer-dest-modal-form">' +
          '<div class="field"><label for="tm-dest">Para onde o estudante foi? (Escola / Cidade — obrigatório)</label><input id="tm-dest" class="field-input" required value="' + esc(sDest.status.transferido.destination || "") + '" placeholder="Ex.: E.E. Machado de Assis — Campinas/SP" /></div>' +
          (state.transferDestModalError ? '<div class="notice red">' + esc(state.transferDestModalError) + '</div>' : '') +
          '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-action="close-dest-modal">Cancelar</button><button type="submit" class="btn btn-primary">' + (state.transferDestActivatePending ? 'Confirmar transferência' : 'Salvar destino') + '</button></div>' +
        '</form></div></div>';
      var tmi = document.getElementById("tm-dest"); if (tmi) tmi.focus();
      return;
    }

    root.innerHTML = "";
  }

  function fullRefresh() {
    var errBox = document.getElementById("load-error-box");
    var appRoot = document.getElementById("app-root");
    if (state.loadError) {
      if (appRoot) appRoot.style.display = "none";
      if (errBox) {
        errBox.style.display = "block";
        errBox.innerHTML =
          '<h2 style="margin:0 0 8px;color:var(--red);font-size:18px">Não foi possível carregar os dados salvos</h2>' +
          '<p style="margin:0 0 16px;color:var(--ink-2);line-height:1.5">' + esc(state.loadError) + '</p>' +
          '<p style="margin:0 0 18px;font-size:12px;color:var(--ink-3)">Seus registros foram protegidos: o aplicativo bloqueou o salvamento para impedir qualquer sobrescrita acidental.</p>' +
          '<button type="button" class="btn btn-primary" data-action="retry-load">Tentar novamente</button>' +
          (state.pendingInvalidYear
            ? ' <button type="button" class="btn btn-secondary" data-action="export-invalid-year-backup">Exportar backup dos dados salvos</button>'
            : '');
      }
      return;
    }
    if (errBox) errBox.style.display = "none";
    if (appRoot) appRoot.style.display = "";
    applyTheme();
    rebuildIndex();
    renderSaveStatus();
    renderSystemBanners();
    renderSidebarAndHeader();
    renderContentOnly();
    renderModals();
  }

  // Event Handlers (delegated)
  function handleDelegatedClick(e) {
    var btn = e.target.closest("button");
    if (!btn || btn.disabled) return;

    var action = btn.getAttribute("data-action");
    if (action === "retry-load") {
      state.invalidYearCancelled = false;
      state.pendingInvalidYear = null;
      state.loadError = null;
      loadStoredDB(function () { fullRefresh(); });
      return;
    }
    // Invalid-year confirmation (load is blocked, so these run before dbReady).
    if (action === "confirm-invalid-year") {
      var pendYear = state.pendingInvalidYear;
      if (!pendYear) return;
      var normYear = normalizeDbWithWarnings(pendYear.raw);
      state.db = normYear.db;
      state.systemWarnings = normYear.warnings;
      state.pendingInvalidYear = null;
      state.invalidYearCancelled = false;
      state.dbReady = true;
      state.loadError = null;
      if (state.db.savedAt) { state.lastSavedAt = state.db.savedAt; state.saveStatus = "saved"; }
      // Persist the confirmed remap immediately so the decision sticks even
      // if the user closes the tab without making another edit.
      scheduleSave();
      fullRefresh();
      return;
    }
    if (action === "cancel-invalid-year") {
      state.invalidYearCancelled = true;
      state.loadError = "Você escolheu não abrir os dados com ano inválido. Nada foi apagado nem alterado. Exporte um backup dos dados salvos ou tente abrir novamente.";
      fullRefresh();
      return;
    }
    if (action === "export-invalid-year-backup") {
      var pendYear2 = state.pendingInvalidYear;
      if (!pendYear2) return;
      downloadFile(JSON.stringify(pendYear2.raw, null, 2), "application/json;charset=utf-8;", "docescolar-backup-ano-invalido-" + todayISO() + ".json");
      return;
    }
    // Two-step delete confirmation (backup already downloaded on 1st click).
    if (action === "confirm-pending-delete") {
      var pd = state.pendingDelete;
      if (!pd) return;
      state.pendingDelete = null;
      if (pd.kind === "class") {
        syncDiaryNumbersForDb(state.db);
        state.db.classes = state.db.classes.filter(function (c) { return c.id !== pd.id; });
        state.db.students = state.db.students.filter(function (s) { return s.classId !== pd.id; });
        state.db.students.forEach(function (s) { s.previousClasses = s.previousClasses.filter(function (p) { return p.classId !== pd.id; }); });
        state.confirmDeleteClassId = null;
        if (state.classId === pd.id) state.classId = "all";
        saveNow({ allowEmptyOverwrite: true });
      } else {
        syncDiaryNumbersForDb(state.db);
        state.db.students = state.db.students.filter(function (s) { return s.id !== pd.id; });
        state.confirmDeleteStudentId = null;
        saveNow({ allowEmptyOverwrite: true });
      }
      fullRefresh();
      return;
    }
    if (action === "cancel-pending-delete") {
      state.pendingDelete = null;
      fullRefresh();
      return;
    }
    if (!state.dbReady) return;

    if (action === "retry-save") {
      saveNow();
      return;
    }
    if (action === "dismiss-warnings") {
      state.systemWarnings = [];
      renderSystemBanners();
      return;
    }
    if (action === "dismiss-app-notice") {
      state.appNotice = null;
      renderSystemBanners();
      return;
    }
    if (action === "recover-orphans") {
      var nowRec = new Date().toISOString();
      var byYearCreated = Object.create(null);
      var moved = 0;
      for (var oi = 0; oi < state.db.students.length; oi++) {
        var os = state.db.students[oi];
        if (idx.classMap[os.classId]) continue;
        var oyr = os.schoolYear;
        var targetClsId = byYearCreated[oyr];
        if (!targetClsId) {
          var existingRec = state.db.classes.filter(function (c) {
            return c.schoolYear === oyr && normalizeEntityKey(c.name) === normalizeEntityKey("Turma recuperada");
          })[0];
          if (existingRec) {
            targetClsId = existingRec.id;
          } else {
            var newCls = { id: uid("turma_rec_" + oyr), name: "Turma recuperada", shift: "Manhã", schoolYear: oyr, createdAt: nowRec };
            state.db.classes.push(newCls);
            targetClsId = newCls.id;
          }
          byYearCreated[oyr] = targetClsId;
        }
        os.classId = targetClsId;
        os.history.unshift({ id: uid("h"), timestamp: nowRec, action: "Aluno vinculado automaticamente à Turma recuperada" });
        if (os.history.length > 20) os.history.length = 20;
        moved++;
      }
      if (moved > 0) {
        state.systemWarnings = [];
        state.appNotice = { type: "green", text: moved + ' aluno(s) recuperado(s) e vinculado(s) a "Turma recuperada".' };
        saveNow();
        fullRefresh();
      }
      return;
    }
    if (action === "cancel-pending-transfer") {
      state.pendingTransferStudentId = null;
      state.pendingTransferDest = "";
      state.pendingTransferError = "";
      renderContentOnly();
      return;
    }
    if (action === "prev-year") {
      var i = SCHOOL_YEARS.indexOf(state.year);
      if (i > 0) { state.year = SCHOOL_YEARS[i - 1]; state.classId = "all"; state.page = 1; renderSidebarAndHeader(); renderContentOnly(); }
      return;
    }
    if (action === "next-year") {
      var i2 = SCHOOL_YEARS.indexOf(state.year);
      if (i2 < SCHOOL_YEARS.length - 1) { state.year = SCHOOL_YEARS[i2 + 1]; state.classId = "all"; state.page = 1; renderSidebarAndHeader(); renderContentOnly(); }
      return;
    }
    if (action === "open-colors") { state.modal = "colors"; renderModals(); return; }
    if (action === "reset-colors") {
      state.db.appearance = { themePreset: "secretaria", accentColor: "#1d4ed8" };
      applyTheme();
      scheduleSave();
      renderModals();
      return;
    }
    if (action === "new-class") { state.editingClassId = null; state.classColorDraft = ""; state.classFormError = ""; state.modal = "class"; renderModals(); return; }
    if (action === "new-student") {
      if (!(idx.classesByYear[state.year] || []).length) { state.editingClassId = null; state.classColorDraft = ""; state.classFormError = ""; state.modal = "class"; }
      else {
        state.editingStudentId = null;
        state.studentColorDraft = "";
        state.studentModalTab = "single";
        state.studentImportText = "";
        state.studentImportMeta = null;
        state.studentImportLoading = false;
        state.studentImportError = "";
        state.modal = "student";
      }
      renderModals();
      return;
    }
    if (action === "pick-student-file") {
      if (!state.studentImportLoading) {
        var sfi = document.getElementById("import-students-file");
        if (sfi) sfi.click();
      }
      return;
    }
    if (action === "open-export") {
      state.exportScope = state.classId !== "all" ? "class" : "year";
      state.exportNotice = null;
      state.pendingRestore = null;
      state.confirmClearYear = false;
      state.modal = "export";
      renderModals();
      return;
    }
    if (action === "close-modal") {
      state.modal = null;
      state.transferClassStudentId = null;
      state.transferClassError = "";
      state.classFormError = "";
      state.pendingRestore = null;
      state.confirmClearYear = false;
      renderModals();
      return;
    }
    if (action === "close-prog-modal") { state.progSubjectsStudentId = null; renderModals(); return; }
    if (action === "close-dest-modal") {
      state.transferDestStudentId = null;
      state.transferDestActivatePending = false;
      state.transferDestModalError = "";
      renderModals();
      return;
    }
    if (action === "cancel-del-class") { state.confirmDeleteClassId = null; renderSidebarAndHeader(); return; }
    if (action === "cancel-del-student") { state.confirmDeleteStudentId = null; renderContentOnly(); return; }
    if (action === "copy-prev-classes") {
      var prev = idx.classesByYear[state.year - 1] || [];
      var existingYearClasses = idx.classesByYear[state.year] || [];
      var existingKeys = Object.create(null);
      for (var ek = 0; ek < existingYearClasses.length; ek++) {
        existingKeys[normalizeEntityKey(existingYearClasses[ek].name) + "|" + normalizeEntityKey(existingYearClasses[ek].shift)] = true;
      }
      var now = new Date().toISOString();
      for (var p = 0; p < prev.length; p++) {
        var kCopy = normalizeEntityKey(prev[p].name) + "|" + normalizeEntityKey(prev[p].shift);
        if (existingKeys[kCopy]) continue;
        existingKeys[kCopy] = true;
        state.db.classes.push({ id: uid("turma_" + state.year), name: prev[p].name, shift: prev[p].shift, color: prev[p].color, schoolYear: state.year, createdAt: now });
      }
      scheduleSave();
      fullRefresh();
      return;
    }
    if (action === "page-prev") { if (state.page > 1) { state.page--; renderContentOnly(); } return; }
    if (action === "page-next") { state.page++; renderContentOnly(); return; }
    if (action === "exp-pdf" || action === "exp-xls" || action === "exp-csv") {
      var exp = getExportRoster();
      if (!exp.items.length) { state.exportNotice = { type: "red", text: "Não há alunos neste recorte." }; renderModals(); return; }
      if (action === "exp-pdf") {
        exportPDF(exp.items, exp.subtitle, exp.label, exp.showClassCol);
        state.exportNotice = { type: "green", text: "PDF salvo diretamente com " + exp.items.length + " registro(s)!" };
      } else if (action === "exp-xls") {
        exportExcelXML(exp.items, exp.label);
        state.exportNotice = { type: "green", text: "Planilha Excel (.xls) gerada com " + exp.items.length + " registro(s)." };
      } else {
        exportCSV(exp.items, exp.label);
        state.exportNotice = { type: "green", text: "Arquivo CSV gerado com " + exp.items.length + " registro(s)." };
      }
      renderModals();
      return;
    }
    if (action === "exp-print") { state.modal = null; renderModals(); setTimeout(function () { window.print(); }, 100); return; }
    if (action === "exp-json") {
      downloadFile(JSON.stringify(state.db, null, 2), "application/json;charset=utf-8;", "docescolar-backup-2027-2040-" + todayISO() + ".json");
      state.exportNotice = { type: "green", text: "Backup completo (.json) salvo em Downloads." };
      renderModals();
      return;
    }
    if (action === "exp-source") {
      // O codigo-fonte do aplicativo portatil e o proprio arquivo .html.
      // Baixa uma copia dele como .txt, sem os dados que estao na tela
      // (nomes de alunos e turmas), para nao vazar dados de alunos.
      try {
        var docClone = document.documentElement.cloneNode(true);
        var appRootCopy = docClone.querySelector("#app-root");
        if (appRootCopy) appRootCopy.innerHTML = "";
        var modalRootCopy = docClone.querySelector("#modal-root");
        if (modalRootCopy) modalRootCopy.innerHTML = "";
        var errBoxCopy = docClone.querySelector("#load-error-box");
        if (errBoxCopy) errBoxCopy.innerHTML = "";
        var srcTxt = "<!DOCTYPE html>\n" + docClone.outerHTML;
        downloadFile(srcTxt, "text/plain;charset=utf-8;", "DocEscolar-Portatil-v1.4.0-codigo-fonte.txt");
        state.exportNotice = { type: "green", text: "Código-fonte do aplicativo portátil baixado (DocEscolar-Portatil-v1.4.0-codigo-fonte.txt)." };
      } catch (err) {
        state.exportNotice = { type: "red", text: "Não foi possível baixar o código-fonte. Tente novamente." };
      }
      renderModals();
      return;
    }
    if (action === "import-json") {
      state.confirmClearYear = false;
      var fi = document.getElementById("import-json-input");
      if (fi) fi.click();
      return;
    }
    if (action === "cancel-restore-json") {
      state.pendingRestore = null;
      renderModals();
      return;
    }
    if (action === "confirm-restore-json") {
      if (!state.pendingRestore) return;
      if (hasPopulatedData(state.db)) exportAutoBackupJSON("restaurar");
      state.db = state.pendingRestore.db;
      state.systemWarnings = state.pendingRestore.warnings || [];
      state.pendingRestore = null;
      state.classId = "all";
      state.page = 1;
      saveNow({ allowEmptyOverwrite: true });
      state.exportNotice = { type: "green", text: "Backup anterior salvo e dados restaurados (" + state.db.students.length + " aluno(s))." };
      fullRefresh();
      return;
    }
    if (action === "clear-year") {
      state.pendingRestore = null;
      state.confirmClearYear = true;
      renderModals();
      return;
    }
    if (action === "cancel-clear-year") {
      state.confirmClearYear = false;
      renderModals();
      return;
    }
    if (action === "confirm-clear-year") {
      if (hasPopulatedData(state.db)) exportAutoBackupJSON("limpar");
      syncDiaryNumbersForDb(state.db);
      state.db.students = state.db.students.filter(function (s) { return Number(s.schoolYear) !== state.year; });
      state.confirmClearYear = false;
      saveNow({ allowEmptyOverwrite: true });
      state.exportNotice = { type: "green", text: "Backup de segurança salvo e alunos de " + state.year + " removidos." };
      fullRefresh();
      return;
    }

    var pickTheme = btn.getAttribute("data-pick-theme");
    if (pickTheme) {
      var tObj = getThemeObj(pickTheme);
      state.db.appearance = { themePreset: tObj.id, accentColor: tObj.accent };
      applyTheme();
      scheduleSave();
      renderModals();
      return;
    }

    var pickAccent = btn.getAttribute("data-pick-accent");
    if (pickAccent) {
      if (!state.db.appearance) state.db.appearance = { themePreset: "secretaria", accentColor: pickAccent };
      else state.db.appearance.accentColor = pickAccent;
      applyTheme();
      scheduleSave();
      renderModals();
      return;
    }

    var pickClassColor = btn.getAttribute("data-pick-class-color");
    if (pickClassColor !== null) {
      state.classColorDraft = pickClassColor;
      renderModals();
      return;
    }

    var pickStudentColor = btn.getAttribute("data-pick-student-color");
    if (pickStudentColor !== null) {
      state.studentColorDraft = pickStudentColor;
      renderModals();
      return;
    }

    var setStColor = btn.getAttribute("data-set-student-color");
    if (setStColor) {
      var cp = setStColor.split("|");
      var stC = idx.studentMap[cp[0]];
      if (stC) {
        stC.nameColor = validHex(cp[1]) || undefined;
        scheduleSave();
        renderContentOnly();
      }
      return;
    }

    var cid = btn.getAttribute("data-class");
    if (cid) { state.classId = cid; state.page = 1; renderSidebarAndHeader(); renderContentOnly(); return; }

    var editCid = btn.getAttribute("data-edit-class");
    if (editCid) {
      state.editingClassId = editCid;
      state.classColorDraft = (idx.classMap[editCid] && idx.classMap[editCid].color) || "";
      state.classFormError = "";
      state.modal = "class";
      renderModals();
      return;
    }

    var askDelCid = btn.getAttribute("data-ask-del-class");
    if (askDelCid) { state.confirmDeleteClassId = askDelCid; renderSidebarAndHeader(); return; }

    var confDelCid = btn.getAttribute("data-confirm-del-class");
    if (confDelCid) {
      // 1st click on "Excluir" (turma): ONLY download the safety backup and
      // open the confirmation. Nothing is deleted here.
      var delCls = null;
      for (var ci = 0; ci < state.db.classes.length; ci++) {
        if (state.db.classes[ci].id === confDelCid) delCls = state.db.classes[ci];
      }
      if (delCls) {
        var delCount = 0;
        for (var si = 0; si < state.db.students.length; si++) {
          if (state.db.students[si].classId === confDelCid) delCount++;
        }
        var backupFileC = exportAutoBackupJSON("excluir");
        state.pendingDelete = {
          kind: "class",
          id: confDelCid,
          label: delCls.name + " (" + delCls.shift + ")",
          detail: delCount + " aluno(s) serão apagados junto com a turma.",
          backupFile: backupFileC
        };
      }
      state.confirmDeleteClassId = null;
      fullRefresh();
      return;
    }

    var flt = btn.getAttribute("data-filter");
    if (flt) { state.filter = flt; state.page = 1; renderContentOnly(); return; }

    var vw = btn.getAttribute("data-view");
    if (vw) { state.view = vw; renderContentOnly(); return; }

    var skey = btn.getAttribute("data-select-key");
    if (skey) {
      state.rosterKey = skey;
      state.confirmDeleteStudentId = null;
      state.pendingTransferStudentId = null;
      state.pendingTransferError = "";
      renderContentOnly();
      return;
    }

    var openSheet = btn.getAttribute("data-open-from-sheet");
    if (openSheet) { state.rosterKey = openSheet; state.view = "ledger"; renderContentOnly(); return; }

    var docPair = btn.getAttribute("data-toggle-doc");
    if (docPair) {
      var parts = docPair.split("|");
      var st = idx.studentMap[parts[0]];
      if (!st) return;
      var dk = parts[1];
      var now = new Date().toISOString();
      var next = !(st.documents[dk] && st.documents[dk].delivered);
      st.documents[dk] = { delivered: next, deliveredAt: next ? now : null };
      var dLabel = ALL_DOCS.filter(function (x) { return x.key === dk; })[0].label;
      st.history.unshift({ id: uid("h"), timestamp: now, action: (next ? "Registrou entrega: " : "Removeu marcação: ") + dLabel });
      if (st.history.length > 20) st.history.length = 20;
      scheduleSave();
      renderContentOnly();
      return;
    }

    var stPair = btn.getAttribute("data-toggle-status");
    if (stPair) {
      var sp = stPair.split("|");
      var sObj = idx.studentMap[sp[0]];
      if (!sObj) return;
      var sk = sp[1];
      var now2 = new Date().toISOString();
      var nextA = !sObj.status[sk].active;
      if (sk === "transferido") {
        if (nextA) {
          // Require non-empty destination before activating Transferido
          state.pendingTransferStudentId = sObj.id;
          state.pendingTransferDest = sObj.status.transferido.destination || "";
          state.pendingTransferError = "";
          renderContentOnly();
          var inpP = document.getElementById("transfer-dest-input");
          if (inpP) inpP.focus();
          return;
        } else {
          state.pendingTransferStudentId = null;
          state.pendingTransferDest = "";
          state.pendingTransferError = "";
          sObj.status.transferido = { active: false, recordedAt: null, destination: "" };
          sObj.history.unshift({ id: uid("h"), timestamp: now2, action: "Removeu ocorrência: Transferido (outra escola)" });
        }
      } else if (sk === "deixouDeFrequentar") {
        sObj.status.deixouDeFrequentar = { active: nextA, recordedAt: nextA ? now2 : null };
        if (nextA && sObj.status.transferido.active) {
          sObj.status.transferido = { active: false, recordedAt: null, destination: "" };
          sObj.history.unshift({ id: uid("h"), timestamp: now2, action: "Removeu Transferido automaticamente ao marcar Deixou de Frequentar" });
        }
        if (nextA && state.pendingTransferStudentId === sObj.id) {
          state.pendingTransferStudentId = null;
          state.pendingTransferDest = "";
          state.pendingTransferError = "";
        }
        sObj.history.unshift({ id: uid("h"), timestamp: now2, action: (nextA ? "Marcou ocorrência: " : "Removeu ocorrência: ") + STATUS_LABELS[sk] });
      } else if (sk === "progressaoParcial") {
        sObj.status.progressaoParcial.active = nextA;
        sObj.status.progressaoParcial.recordedAt = nextA ? now2 : null;
        if (!nextA) sObj.status.progressaoParcial.subjects = "";
        sObj.history.unshift({ id: uid("h"), timestamp: now2, action: (nextA ? "Marcou ocorrência: " : "Removeu ocorrência: ") + STATUS_LABELS[sk] });
      } else {
        sObj.status[sk] = { active: nextA, recordedAt: nextA ? now2 : null };
        sObj.history.unshift({ id: uid("h"), timestamp: now2, action: (nextA ? "Marcou ocorrência: " : "Removeu ocorrência: ") + STATUS_LABELS[sk] });
      }
      if (sObj.history.length > 20) sObj.history.length = 20;
      scheduleSave();
      renderContentOnly();
      if (sk === "progressaoParcial" && nextA) {
        var pinp = document.getElementById("prog-subj-input");
        if (pinp) pinp.focus();
      }
      return;
    }

    var sheetPr = btn.getAttribute("data-sheet-prog");
    if (sheetPr) {
      var sPr = idx.studentMap[sheetPr];
      if (!sPr) return;
      var nowPr = new Date().toISOString();
      var nextPr = !sPr.status.progressaoParcial.active;
      sPr.status.progressaoParcial.active = nextPr;
      sPr.status.progressaoParcial.recordedAt = nextPr ? nowPr : null;
      if (!nextPr) sPr.status.progressaoParcial.subjects = "";
      sPr.history.unshift({ id: uid("h"), timestamp: nowPr, action: nextPr ? "Marcou ocorrência: Progressão Parcial" : "Removeu ocorrência: Progressão Parcial" });
      if (sPr.history.length > 20) sPr.history.length = 20;
      if (nextPr) state.progSubjectsStudentId = sheetPr;
      scheduleSave();
      renderContentOnly();
      renderModals();
      return;
    }

    var editProg = btn.getAttribute("data-edit-prog");
    if (editProg) { state.progSubjectsStudentId = editProg; renderModals(); return; }

    var sheetTr = btn.getAttribute("data-sheet-transfer");
    if (sheetTr) {
      var sTr = idx.studentMap[sheetTr];
      if (!sTr) return;
      var now3 = new Date().toISOString();
      var nextTr = !sTr.status.transferido.active;
      if (nextTr) {
        // Require destination via modal before activating Transferido
        state.transferDestStudentId = sheetTr;
        state.transferDestActivatePending = true;
        state.transferDestModalError = "";
        renderModals();
        return;
      }
      sTr.status.transferido = { active: false, recordedAt: null, destination: "" };
      sTr.history.unshift({ id: uid("h"), timestamp: now3, action: "Removeu ocorrência: Transferido" });
      if (sTr.history.length > 20) sTr.history.length = 20;
      scheduleSave();
      renderContentOnly();
      return;
    }

    var editDest = btn.getAttribute("data-edit-dest");
    if (editDest) {
      state.transferDestStudentId = editDest;
      state.transferDestActivatePending = false;
      state.transferDestModalError = "";
      renderModals();
      return;
    }

    var tcId = btn.getAttribute("data-transfer-class");
    if (tcId) { state.transferClassStudentId = tcId; state.transferClassError = ""; state.modal = "transferClass"; renderModals(); return; }

    var esId = btn.getAttribute("data-edit-student");
    if (esId) {
      state.editingStudentId = esId;
      state.studentColorDraft = (idx.studentMap[esId] && idx.studentMap[esId].nameColor) || "";
      state.studentImportError = "";
      state.modal = "student";
      renderModals();
      return;
    }

    var askDelS = btn.getAttribute("data-ask-del-student");
    if (askDelS) { state.confirmDeleteStudentId = askDelS; renderContentOnly(); return; }

    var confDelS = btn.getAttribute("data-confirm-del-student");
    if (confDelS) {
      // 1st click on "Excluir" (aluno): ONLY download the safety backup and
      // open the confirmation. Nothing is deleted here.
      var delStu = null;
      for (var di = 0; di < state.db.students.length; di++) {
        if (state.db.students[di].id === confDelS) delStu = state.db.students[di];
      }
      if (delStu) {
        var backupFileS = exportAutoBackupJSON("excluir");
        state.pendingDelete = {
          kind: "student",
          id: confDelS,
          label: delStu.name,
          detail: "O número do diário dele não será reutilizado.",
          backupFile: backupFileS
        };
      }
      state.confirmDeleteStudentId = null;
      fullRefresh();
      return;
    }

    var smTab = btn.getAttribute("data-sm-tab");
    if (smTab) { state.studentModalTab = smTab; state.studentImportError = ""; renderModals(); return; }

    var expScope = btn.getAttribute("data-exp-scope");
    if (expScope) { state.exportScope = expScope; state.exportNotice = null; renderModals(); return; }
  }

  function handleDelegatedChange(e) {
    if (!state.dbReady) return;
    var t = e.target;
    if (t.id === "custom-accent-picker") {
      var hx = validHex(t.value);
      if (hx) {
        if (!state.db.appearance) state.db.appearance = { themePreset: "secretaria", accentColor: hx };
        else state.db.appearance.accentColor = hx;
        applyTheme();
        scheduleSave();
      }
      return;
    }
    if (t.id === "year-select") {
      state.year = Number(t.value);
      state.classId = "all";
      state.page = 1;
      renderSidebarAndHeader();
      renderContentOnly();
      return;
    }
    if (t.id === "pagesize-select") {
      state.pageSize = Number(t.value);
      state.page = 1;
      renderContentOnly();
      return;
    }
    if (t.id === "m-student-date") {
      var box = document.getElementById("may-rule-notice");
      if (!box) return;
      var v = t.value;
      var am = requiresBoletim(v);
      box.className = "notice " + (am ? "amber" : "");
      box.innerHTML = (am ? "<strong>Matrícula a partir de maio:</strong> o item <strong>Boletim escolar</strong> é obrigatório (7 obrigatórios + Foto 3x4 opcional)." : "Matrícula até abril: 6 documentos obrigatórios (Protocolo, Certidão, RG, CPF, Comprovante de residência e Histórico Escolar) + Foto 3x4 opcional.") +
        "<br/><span>" + (v > state.year + "-02-15" ? "Inclusão após 15/02/" + state.year + ": entra em ordem alfabética na listagem, mas recebe o próximo maior número do diário." : "Inclusão até 15/02/" + state.year + ": sem número até 15/02; depois entra na ordem alfabética.") + "</span>";
      return;
    }
    if (t.id === "import-students-file" && t.files && t.files[0]) {
      var impFile = t.files[0];
      if (impFile.size > MAX_IMPORT_FILE_SIZE_BYTES) {
        t.value = "";
        state.studentImportLoading = false;
        state.studentImportMeta = null;
        state.studentImportText = "";
        state.studentImportError = "O arquivo selecionado excede o limite de 10 MB. Divida ou reduza o arquivo antes de importar.";
        renderModals();
        return;
      }
      state.studentImportLoading = true;
      state.studentImportError = "";
      renderModals();
      parseOfflineStudentFile(impFile).then(function (res) {
        state.studentImportLoading = false;
        state.studentImportMeta = { fileName: res.fileName, sourceLabel: res.sourceLabel, warnings: res.warnings || [] };
        state.studentImportText = res.names.join("\\n");
        if (!res.names.length) {
          state.studentImportError = (res.warnings && res.warnings[0]) || "Nenhum nome de aluno foi encontrado neste arquivo.";
        }
        renderModals();
      }).catch(function (err) {
        state.studentImportLoading = false;
        state.studentImportMeta = null;
        state.studentImportText = "";
        state.studentImportError = (err && err.message) ? err.message : "Não foi possível ler este arquivo.";
        renderModals();
      });
      return;
    }
    if (t.id === "import-json-input" && t.files && t.files[0]) {
      var chosenFile = t.files[0];
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          var valid = validateRawDbCandidate(parsed);
          if (!valid.ok) throw new Error(valid.error);
          var badYears = [];
          var checkYear = function (rec) {
            var y = rec && rec.schoolYear != null ? Number(rec.schoolYear) : NaN;
            if (SCHOOL_YEARS.indexOf(y) === -1) {
              var lbl = rec && rec.schoolYear != null ? String(rec.schoolYear) : "ausente";
              if (badYears.indexOf(lbl) === -1) badYears.push(lbl);
            }
          };
          for (var ci = 0; ci < parsed.classes.length; ci++) checkYear(parsed.classes[ci]);
          for (var si = 0; si < parsed.students.length; si++) checkYear(parsed.students[si]);
          if (badYears.length > 0) {
            throw new Error("Ano inválido no arquivo. Anos aceitos: 2027 a 2040. (Encontrado: " + badYears.join(", ") + ")");
          }
          var norm = normalizeDbWithWarnings(parsed);
          state.pendingRestore = { fileName: chosenFile.name, db: norm.db, warnings: norm.warnings };
          state.confirmClearYear = false;
          state.exportNotice = null;
          renderModals();
        } catch (err) {
          state.pendingRestore = null;
          state.exportNotice = { type: "red", text: (err && err.message) ? err.message : "Arquivo de backup inválido." };
          renderModals();
        }
      };
      reader.readAsText(chosenFile);
      t.value = "";
    }
  }

  function handleDelegatedSubmit(e) {
    if (!state.dbReady) return;
    var form = e.target;
    if (form.id === "class-form") {
      e.preventDefault();
      var name = document.getElementById("m-class-name").value.trim();
      var shift = document.getElementById("m-class-shift").value;
      var col = validHex(state.classColorDraft) || undefined;
      if (!name) return;
      var dupCls = (idx.classesByYear[state.year] || []).some(function (c) {
        return c.id !== state.editingClassId &&
          normalizeEntityKey(c.name) === normalizeEntityKey(name) &&
          normalizeEntityKey(c.shift) === normalizeEntityKey(shift);
      });
      if (dupCls) {
        state.classFormError = 'Já existe uma turma "' + name + '" no turno "' + shift + '" em ' + state.year + ".";
        renderModals();
        return;
      }
      state.classFormError = "";
      if (state.editingClassId && idx.classMap[state.editingClassId]) {
        idx.classMap[state.editingClassId].name = name;
        idx.classMap[state.editingClassId].shift = shift;
        idx.classMap[state.editingClassId].color = col;
      } else {
        var nc = { id: uid("turma_" + state.year), name: name, shift: shift, color: col, schoolYear: state.year, createdAt: new Date().toISOString() };
        state.db.classes.push(nc);
        state.classId = nc.id;
      }
      state.modal = null;
      scheduleSave();
      fullRefresh();
      return;
    }

    if (form.id === "student-form") {
      e.preventDefault();
      var classId = document.getElementById("m-student-class").value;
      var enrolledAt = document.getElementById("m-student-date").value;
      var errBox = document.getElementById("student-form-err");
      var cls = idx.classMap[classId];
      var clsName = cls ? cls.name : "Turma";
      var now = new Date().toISOString();
      var studentsInYear = idx.studentsByYear[state.year] || [];
      var yearTotal = studentsInYear.length;
      var sColor = validHex(state.studentColorDraft) || undefined;

      // Build set of existing student names in target class
      var existingNamesInClass = Object.create(null);
      for (var ecIdx = 0; ecIdx < studentsInYear.length; ecIdx++) {
        var ecs = studentsInYear[ecIdx];
        if (ecs.classId === classId && ecs.id !== state.editingStudentId) {
          existingNamesInClass[normalizeEntityKey(ecs.name)] = true;
        }
      }

      if (state.editingStudentId && idx.studentMap[state.editingStudentId]) {
        var es = idx.studentMap[state.editingStudentId];
        var newName = sanitizeName(document.getElementById("m-student-name").value);
        if (!newName) return;
        if (existingNamesInClass[normalizeEntityKey(newName)]) {
          errBox.style.display = "block";
          errBox.textContent = 'Já existe um aluno chamado "' + newName + '" nesta turma.';
          return;
        }
        // Freeze existing diary numbers before renaming so no student's number ever shifts
        syncDiaryNumbersForDb(state.db);
        var dateChanged = es.enrolledAt !== enrolledAt;
        es.name = newName;
        es.nameColor = sColor;
        es.enrolledAt = enrolledAt;
        if (dateChanged && (!es.previousClasses || !es.previousClasses.length)) es.classJoinedAt = enrolledAt;
        es.history.unshift({ id: uid("h"), timestamp: now, action: "Atualizou cadastro (" + clsName + " · matrícula " + fmtDateBR(enrolledAt) + ")" });
        if (es.history.length > 20) es.history.length = 20;
      } else if (state.studentModalTab === "single") {
        var nm = sanitizeName(document.getElementById("m-student-name").value);
        if (!nm) return;
        if (existingNamesInClass[normalizeEntityKey(nm)]) {
          errBox.style.display = "block";
          errBox.textContent = 'O aluno "' + nm + '" já está cadastrado nesta turma.';
          return;
        }
        if (yearTotal >= MAX_STUDENTS_PER_YEAR) {
          errBox.style.display = "block";
          errBox.textContent = "O ano " + state.year + " atingiu o limite de 5.000 alunos.";
          return;
        }
        var ns = {
          id: uid("alu"), name: nm, nameColor: sColor, classId: classId, schoolYear: state.year, enrolledAt: enrolledAt, classJoinedAt: enrolledAt,
          diaryNumber: null,
          transferredFromClassName: null, previousClasses: [], createdAt: now, documents: emptyDocs(),
          status: { suportePedagogico: { active: false, recordedAt: null }, progressaoParcial: { active: false, recordedAt: null, subjects: "" }, transferido: { active: false, recordedAt: null, destination: "" }, deixouDeFrequentar: { active: false, recordedAt: null } },
          history: [{ id: uid("h"), timestamp: now, action: "Aluno cadastrado na turma " + clsName + " (matrícula em " + fmtDateBR(enrolledAt) + ")" }]
        };
        state.db.students.push(ns);
        syncDiaryNumbersForDb(state.db);
        state.rosterKey = "active_" + ns.id + "_" + ns.classId;
      } else {
        var rawMultiEl = state.studentModalTab === "file"
          ? document.getElementById("m-student-import-review")
          : document.getElementById("m-student-bulk");
        var rawMultiVal = rawMultiEl ? rawMultiEl.value : (state.studentModalTab === "file" ? state.studentImportText : "");
        var lines = String(rawMultiVal || "").split(/\\r?\\n/).map(sanitizeName).filter(Boolean);
        if (!lines.length) {
          errBox.style.display = "block";
          errBox.textContent = state.studentModalTab === "file"
            ? "Selecione um arquivo Excel, Word ou PDF com os nomes dos alunos."
            : "Cole ou digite pelo menos um nome de aluno.";
          return;
        }
        var uniqueToAdd = [], skippedDup = 0, seenBatch = Object.create(null);
        for (var li = 0; li < lines.length; li++) {
          var lk = normalizeEntityKey(lines[li]);
          if (!lk || seenBatch[lk] || existingNamesInClass[lk]) { skippedDup++; continue; }
          seenBatch[lk] = true;
          uniqueToAdd.push(lines[li]);
        }
        if (!uniqueToAdd.length) {
          errBox.style.display = "block";
          errBox.textContent = "Todos os " + lines.length + " nome(s) da lista já estão cadastrados nesta turma.";
          return;
        }
        var rem = MAX_STUDENTS_PER_YEAR - yearTotal;
        if (uniqueToAdd.length > rem) {
          errBox.style.display = "block";
          errBox.textContent = "Foram detectados " + uniqueToAdd.length + " novos nomes, mas restam " + rem + " vaga(s) em " + state.year + ".";
          return;
        }
        var histPrefix = state.studentModalTab === "file" ? "Importado de arquivo na turma " : "Cadastrado em lote na turma ";
        for (var bi = 0; bi < uniqueToAdd.length; bi++) {
          state.db.students.push({
            id: uid("alu"), name: uniqueToAdd[bi], classId: classId, schoolYear: state.year, enrolledAt: enrolledAt, classJoinedAt: enrolledAt,
            diaryNumber: null,
            transferredFromClassName: null, previousClasses: [], createdAt: now, documents: emptyDocs(),
            status: { suportePedagogico: { active: false, recordedAt: null }, progressaoParcial: { active: false, recordedAt: null, subjects: "" }, transferido: { active: false, recordedAt: null, destination: "" }, deixouDeFrequentar: { active: false, recordedAt: null } },
            history: [{ id: uid("h"), timestamp: now, action: histPrefix + clsName + " (matrícula em " + fmtDateBR(enrolledAt) + ")" }]
          });
        }
        syncDiaryNumbersForDb(state.db);
        if (skippedDup > 0) {
          state.appNotice = { type: "amber", text: uniqueToAdd.length + " aluno(s) adicionado(s) em " + clsName + ". " + skippedDup + " nome(s) duplicado(s) foram ignorados." };
        }
      }
      state.modal = null;
      scheduleSave();
      fullRefresh();
      return;
    }

    if (form.id === "transfer-class-form") {
      e.preventDefault();
      var ts = idx.studentMap[state.transferClassStudentId];
      var targetId = document.getElementById("tc-target").value;
      var tDate = document.getElementById("tc-date").value;
      if (!ts || !targetId || ts.classId === targetId) return;
      var dateErr = validateTransferDate(tDate, ts.classJoinedAt || ts.enrolledAt, ts.enrolledAt, ts.schoolYear);
      if (dateErr) {
        state.transferClassError = dateErr;
        renderModals();
        return;
      }
      var dupTarget = (idx.studentsByYear[ts.schoolYear] || []).some(function (st) {
        return st.classId === targetId && st.id !== ts.id && normalizeEntityKey(st.name) === normalizeEntityKey(ts.name);
      });
      if (dupTarget) {
        state.transferClassError = 'Já existe um aluno chamado "' + ts.name + '" na turma de destino.';
        renderModals();
        return;
      }
      state.transferClassError = "";
      syncDiaryNumbersForDb(state.db);
      var oldC = idx.classMap[ts.classId];
      var newC = idx.classMap[targetId];
      var oldLbl = oldC ? oldC.name + " (" + oldC.shift + ")" : "Turma anterior";
      var newLbl = newC ? newC.name + " (" + newC.shift + ")" : "Nova turma";
      var nowT = new Date().toISOString();
      var frozenNum = parseDiaryNum(ts.diaryNumber);
      ts.previousClasses.push({
        classId: ts.classId,
        className: oldLbl,
        joinedAt: ts.classJoinedAt || ts.enrolledAt,
        cutAt: tDate,
        movedToClassId: targetId,
        movedToClassName: newLbl,
        diaryNumber: frozenNum
      });
      ts.classId = targetId;
      ts.classJoinedAt = tDate;
      ts.diaryNumber = null;
      ts.transferredFromClassName = oldLbl;
      ts.history.unshift({ id: uid("h"), timestamp: nowT, action: "Transferido de turma: " + oldLbl + " → " + newLbl + " em " + fmtDateBR(tDate) });
      if (ts.history.length > 20) ts.history.length = 20;
      syncDiaryNumbersForDb(state.db);
      scheduleSave();
      state.modal = null;
      state.transferClassStudentId = null;
      fullRefresh();
      return;
    }

    var progStudentId = form.getAttribute("data-prog-form");
    if (progStudentId) {
      e.preventDefault();
      var spObj = idx.studentMap[progStudentId];
      var pVal = document.getElementById("prog-subj-input").value.trim();
      if (spObj && pVal !== spObj.status.progressaoParcial.subjects) {
        spObj.status.progressaoParcial.subjects = pVal;
        spObj.history.unshift({ id: uid("h"), timestamp: new Date().toISOString(), action: pVal ? "Informou disciplina(s) de Progressão Parcial: " + pVal : "Limpou disciplina(s) de Progressão Parcial" });
        if (spObj.history.length > 20) spObj.history.length = 20;
        scheduleSave();
        renderContentOnly();
      }
      return;
    }

    if (form.id === "prog-subj-modal-form") {
      e.preventDefault();
      var spm = idx.studentMap[state.progSubjectsStudentId];
      var pVal2 = document.getElementById("pm-subj").value.trim();
      if (spm && pVal2 !== spm.status.progressaoParcial.subjects) {
        spm.status.progressaoParcial.subjects = pVal2;
        spm.history.unshift({ id: uid("h"), timestamp: new Date().toISOString(), action: pVal2 ? "Informou disciplina(s) de Progressão Parcial: " + pVal2 : "Limpou disciplina(s) de Progressão Parcial" });
        if (spm.history.length > 20) spm.history.length = 20;
        scheduleSave();
      }
      state.progSubjectsStudentId = null;
      renderContentOnly();
      renderModals();
      return;
    }

    var destStudentId = form.getAttribute("data-dest-form");
    if (destStudentId) {
      e.preventDefault();
      var sd = idx.studentMap[destStudentId];
      var val = document.getElementById("transfer-dest-input").value.trim();
      if (!val) {
        state.pendingTransferError = "Informe a escola ou cidade de destino para manter Transferido ativo.";
        state.pendingTransferDest = "";
        renderContentOnly();
        return;
      }
      state.pendingTransferError = "";
      if (sd) {
        var nowD = new Date().toISOString();
        var wasActive = sd.status.transferido.active;
        sd.status.transferido = { active: true, recordedAt: wasActive && sd.status.transferido.recordedAt ? sd.status.transferido.recordedAt : nowD, destination: val };
        if (sd.status.deixouDeFrequentar.active) {
          sd.status.deixouDeFrequentar = { active: false, recordedAt: null };
          sd.history.unshift({ id: uid("h"), timestamp: nowD, action: "Removeu Deixou de Frequentar automaticamente ao marcar Transferido" });
        }
        sd.history.unshift({ id: uid("h"), timestamp: nowD, action: wasActive ? "Atualizou destino da transferência: " + val : "Marcou Transferido (destino: " + val + ")" });
        if (sd.history.length > 20) sd.history.length = 20;
        state.pendingTransferStudentId = null;
        state.pendingTransferDest = "";
        scheduleSave();
        renderContentOnly();
      }
      return;
    }

    if (form.id === "transfer-dest-modal-form") {
      e.preventDefault();
      var sdm = idx.studentMap[state.transferDestStudentId];
      var val2 = document.getElementById("tm-dest").value.trim();
      if (!val2) {
        state.transferDestModalError = "Informe a escola ou cidade de destino.";
        renderModals();
        return;
      }
      if (sdm) {
        var nowD2 = new Date().toISOString();
        var wasActive2 = sdm.status.transferido.active;
        sdm.status.transferido = { active: true, recordedAt: wasActive2 && sdm.status.transferido.recordedAt ? sdm.status.transferido.recordedAt : nowD2, destination: val2 };
        if (sdm.status.deixouDeFrequentar.active) {
          sdm.status.deixouDeFrequentar = { active: false, recordedAt: null };
          sdm.history.unshift({ id: uid("h"), timestamp: nowD2, action: "Removeu Deixou de Frequentar automaticamente ao marcar Transferido" });
        }
        sdm.history.unshift({ id: uid("h"), timestamp: nowD2, action: wasActive2 ? "Atualizou destino da transferência: " + val2 : "Marcou Transferido (destino: " + val2 + ")" });
        if (sdm.history.length > 20) sdm.history.length = 20;
        scheduleSave();
      }
      state.transferDestStudentId = null;
      state.transferDestActivatePending = false;
      state.transferDestModalError = "";
      renderContentOnly();
      renderModals();
    }
  }

  /* ===== 100% OFFLINE EXCEL / WORD / PDF STUDENT IMPORTER ===== */
  var IMP_IGNORE_EXACT = {
    "nome":1,"nome completo":1,"nome do aluno":1,"nome da aluna":1,"nome do estudante":1,"aluno":1,"aluna":1,"alunos":1,
    "estudante":1,"estudantes":1,"discente":1,"turma":1,"turno":1,"serie":1,"ano":1,"ano letivo":1,"matricula":1,"data":1,
    "data matricula":1,"data de matricula":1,"situacao":1,"status":1,"ocorrencias":1,"observacoes":1,"assinatura":1,
    "responsavel":1,"telefone":1,"cpf":1,"rg":1,"numero":1,"n":1,"no":1,"diario":1,"docs":1,"docs obrig":1,"pendente":1,
    "completo":1,"entregue":1,"sim":1,"nao":1,"ok":1,"ativo":1,"cortado":1,"transferido":1,"deixou de frequentar":1,
    "suporte pedagogico":1,"progressao parcial":1,"manha":1,"tarde":1,"noite":1,"integral":1,"total":1,"geral":1,
    "listagem":1,"listagem geral":1,"relacao de alunos":1,"lista de alunos":1,"foto 3x4":1,"historico escolar":1
  };
  var IMP_IGNORE_CONTAINS = [
    "docescolar","controle de documentacao","listagem geral de alunos","aba exclusiva","alunos que necessitam de suporte",
    "alunos em progressao parcial","foto 3x4 e opcional","inclui abas exclusivas","pagina ","pag. ","total de alunos",
    "ativos na listagem","gerado em","secretaria ","governo do estado","prefeitura ","escola ","colegio ",
    "nenhum aluno","disciplina(s) em progressao","cortado da turma","protocolo de transferencia","certidao de nascimento",
    "comprovante de residencia","boletim escolar","historico escolar","http://","https://"
  ];
  // Palavras e frases tipicas de titulo/cabecalho de documento escolar
  // (ex.: "Relacao dos alunos matriculados por turma", "7o ano A - Manha").
  // Nomes de pessoas nunca contem essas palavras, entao e seguro ignorar
  // qualquer linha que as contenha.
  var IMP_TITLE_PHRASES = [
    "lista de alunos","relacao de alunos","relacao dos alunos","relacao dos matriculados",
    "alunos matriculados","alunas matriculadas","nome do aluno","nome da aluna","nome completo",
    "ano letivo","documentacao obrigatoria","lista de chamada","controle de documentacao",
    "secretaria escolar","secretaria municipal","secretaria estadual","secretaria de educacao",
    "escola estadual","escola municipal","colegio estadual","colegio municipal",
    "ensino fundamental","ensino medio","ensino infantil","alunos da turma","alunos por turma",
    "turma da manha","turma da tarde","turma da noite"
  ];
  var IMP_TITLE_WORDS = {
    "relacao":1,"relacoes":1,"matriculado":1,"matriculados":1,"matriculada":1,"matriculadas":1,
    "turma":1,"turmas":1,"escola":1,"escolas":1,"colegio":1,"colegios":1,"aluno":1,"alunos":1,
    "aluna":1,"alunas":1,"documentacao":1,"secretaria":1,"ensino":1,"serie":1,"series":1,
    "turno":1,"turnos":1,"chamada":1,"cabecalho":1,"titulo":1,"lista":1,"listagem":1,
    "relatorio":1,"diretor":1,"diretora":1,"coordenador":1,"coordenadora":1,"coordenacao":1,
    "professor":1,"professora":1,"ano":1
  };
  // Linhas ignoradas por parecerem titulo/cabecalho nesta importacao (para o aviso na revisao).
  var impIgnoredTitles = 0;
  var impSeenTitles = {};
  function impIsTitleLine(c, n) {
    if (!c || !n) return false;
    for (var i = 0; i < IMP_TITLE_PHRASES.length; i++) if (n.indexOf(IMP_TITLE_PHRASES[i]) >= 0) return true;
    var words = n.split(" ");
    for (var j = 0; j < words.length; j++) {
      var w = words[j].replace(/[^a-z]/g, "");
      if (w && IMP_TITLE_WORDS[w]) return true;
    }
    // Rotulo com ":" no meio (ex.: "Nome: Ana Souza", "Turma: 7o ano A")
    var ci = n.indexOf(":");
    if (ci > 0) {
      var before = n.slice(0, ci).split(" ");
      if (before.length > 0 && before.length <= 3) {
        for (var k = 0; k < before.length; k++) {
          var bw = before[k].replace(/[^a-z]/g, "");
          if (bw && (IMP_TITLE_WORDS[bw] || bw === "nome")) return true;
        }
      }
    }
    return false;
  }
  function impNoteTitle(raw) {
    var r = String(raw || "").trim();
    var c = impClean(raw);
    if (!c && r.charAt(r.length - 1) !== ":") return;
    if (r.charAt(r.length - 1) !== ":" && !impIsTitleLine(c, impNorm(c))) return;
    var k = impNorm(c || r);
    if (!k || impSeenTitles[k]) return;
    impSeenTitles[k] = 1;
    impIgnoredTitles++;
  }
  function impNorm(s) {
    return String(s || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/\\s+/g, " ").trim();
  }
  function impClean(raw) {
    var s = String(raw || "").replace(/[\\u0000-\\u001f\\u007f]/g, " ").replace(/\\u00a0/g, " ").trim();
    s = s.replace(/\\s+\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}.*$/, "");
    s = s.replace(/\\s+\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}.*$/, "");
    s = s.replace(/\\s+\\d+\\/\\d+\\s*(\\(\\d+%\\))?.*$/, "");
    s = sanitizeName(s);
    return s.replace(/^["'“”‘’|;,:–—-]+/, "").replace(/["'“”‘’|;,:–—-]+$/, "").trim();
  }
  function impLooksLikeName(raw, allowSingle) {
    // Linha que termina com ":" e rotulo, nao nome (ex.: "Turma:", "Alunos:")
    if (String(raw || "").trim().slice(-1) === ":") return false;
    var c = impClean(raw);
    if (!c || c.length < 3 || c.length > 60) return false;
    var n = impNorm(c);
    if (!n || IMP_IGNORE_EXACT[n]) return false;
    // Titulos e cabecalhos do documento (ex.: "Relacao dos alunos matriculados por turma")
    if (impIsTitleLine(c, n)) return false;
    for (var i = 0; i < IMP_IGNORE_CONTAINS.length; i++) if (n.indexOf(IMP_IGNORE_CONTAINS[i]) >= 0) return false;
    if (/@|\\d/.test(c)) return false;
    if (/^(turma\\s+|ano\\s+letivo|turno\\s*:)/.test(n)) return false;
    var letters = c.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || [];
    if (letters.length < 3 || letters.length / c.replace(/\\s+/g, "").length < 0.8) return false;
    var words = c.split(/\\s+/).filter(Boolean);
    if (words.length > 10 || (!allowSingle && words.length < 2)) return false;
    var good = words.filter(function (w) { return w.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "").length >= 2; });
    return allowSingle ? good.length >= 1 : good.length >= 2;
  }
  function impDedupe(arr) {
    var seen = Object.create(null), out = [];
    for (var i = 0; i < arr.length; i++) {
      var c = impClean(arr[i]), k = impNorm(c);
      if (c && k && !seen[k]) { seen[k] = 1; out.push(c); }
    }
    return out;
  }
  function impFromTable(rows) {
    if (!rows || !rows.length) return [];
    var maxC = 0, r, c;
    for (r = 0; r < rows.length; r++) if (rows[r].length > maxC) maxC = rows[r].length;
    if (!maxC) return [];
    var hRow = -1, hCol = -1;
    var hRe = /^(nome(\\s+completo)?(\\s+do\\s+aluno|\\s+da\\s+aluna|\\s+do\\s+estudante)?|alun[oa]s?|estudantes?|discentes?)$/;
    for (r = 0; r < Math.min(rows.length, 15); r++) {
      for (c = 0; c < rows[r].length; c++) {
        if (hRe.test(impNorm(rows[r][c]))) { hRow = r; hCol = c; break; }
      }
      if (hRow >= 0) break;
    }
    if (hRow >= 0) {
      var colNames = [];
      for (r = hRow + 1; r < rows.length; r++) {
        if (impNorm(rows[r].join(" ")).indexOf("aba exclusiva") >= 0) break;
        var cell = rows[r][hCol] || "";
        if (impLooksLikeName(cell, maxC === 1)) colNames.push(impClean(cell));
        else impNoteTitle(cell);
      }
      if (colNames.length) return impDedupe(colNames);
    }
    var bestCol = -1, bestScore = 0;
    for (c = 0; c < maxC; c++) {
      var sc = 0;
      for (r = 0; r < rows.length; r++) if (impLooksLikeName(rows[r][c] || "", false)) sc++;
      if (sc > bestScore) { bestScore = sc; bestCol = c; }
    }
    if (bestCol >= 0 && bestScore > 0) {
      var picked = [];
      for (r = 0; r < rows.length; r++) {
        if (impLooksLikeName(rows[r][bestCol] || "", false)) picked.push(impClean(rows[r][bestCol]));
        else impNoteTitle(rows[r][bestCol] || "");
      }
      return impDedupe(picked);
    }
    if (maxC <= 2) {
      var single = [];
      for (r = 0; r < rows.length; r++) {
        var foundInRow = false;
        for (c = 0; c < rows[r].length; c++) {
          if (impLooksLikeName(rows[r][c] || "", true)) { single.push(impClean(rows[r][c])); foundInRow = true; break; }
        }
        if (!foundInRow) {
          for (c = 0; c < rows[r].length; c++) impNoteTitle(rows[r][c] || "");
        }
      }
      return impDedupe(single);
    }
    return [];
  }
  function impFromLines(lines) {
    var split = [], multi = 0;
    for (var i = 0; i < lines.length; i++) {
      var ln = String(lines[i] || "").replace(/\\r/g, "").trim();
      if (!ln) continue;
      var cols = ln.indexOf("\\t") >= 0 ? ln.split("\\t") : ln.indexOf("|") >= 0 ? ln.split("|") : ln.indexOf(";") >= 0 ? ln.split(";") : /\\s{2,}/.test(ln) ? ln.split(/\\s{2,}/) : [ln];
      if (cols.length >= 2) multi++;
      split.push(cols.map(function (x) { return x.trim(); }));
    }
    if (multi >= 2) {
      var tRes = impFromTable(split);
      if (tRes.length) return tRes;
    }
    var strict = [];
    for (var j = 0; j < lines.length; j++) {
      var l = String(lines[j] || "").trim();
      if (!l) continue;
      if (impNorm(l).indexOf("aba exclusiva") >= 0) break;
      if (impLooksLikeName(l, false)) strict.push(impClean(l));
      else impNoteTitle(l);
    }
    if (strict.length) return impDedupe(strict);
    var relaxed = [];
    for (var k = 0; k < lines.length; k++) if (impLooksLikeName(lines[k], true)) relaxed.push(impClean(lines[k]));
    return impDedupe(relaxed);
  }
  function inflateBytes(u8, mode) {
    var ds = new DecompressionStream(mode);
    var w = ds.writable.getWriter();
    w.write(u8);
    w.close();
    return new Response(ds.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function readZipMap(buf, wantedList) {
    var bytes = new Uint8Array(buf), view = new DataView(buf), eocd = -1;
    for (var i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return Promise.resolve({});
    var count = view.getUint16(eocd + 10, true), off = view.getUint32(eocd + 16, true);
    var dec = new TextDecoder("utf-8"), result = {}, tasks = [];
    for (var e = 0; e < count; e++) {
      if (off + 46 > bytes.length || view.getUint32(off, true) !== 0x02014b50) break;
      var method = view.getUint16(off + 10, true), cSize = view.getUint32(off + 20, true);
      var nLen = view.getUint16(off + 28, true), xLen = view.getUint16(off + 30, true), cmLen = view.getUint16(off + 32, true);
      var lOff = view.getUint32(off + 42, true);
      var name = dec.decode(bytes.subarray(off + 46, off + 46 + nLen));
      off += 46 + nLen + xLen + cmLen;
      var low = name.toLowerCase();
      var match = wantedList.some(function (w) { return typeof w === "string" ? low === w : w.test(low); });
      if (!match) continue;
      if (lOff + 30 > bytes.length || view.getUint32(lOff, true) !== 0x04034b50) continue;
      var lnLen = view.getUint16(lOff + 26, true), lxLen = view.getUint16(lOff + 28, true);
      var start = lOff + 30 + lnLen + lxLen;
      var slice = bytes.subarray(start, start + cSize);
      (function (k, m, s) {
        if (m === 0) { result[k] = dec.decode(s); }
        else if (m === 8) {
          tasks.push(inflateBytes(s, "deflate-raw").then(function (raw) { result[k] = dec.decode(raw); }));
        }
      })(low, method, slice);
    }
    return Promise.all(tasks).then(function () { return result; });
  }
  function colRefToIdx(ref) {
    var letters = String(ref || "").replace(/[^A-Z]/gi, "").toUpperCase(), n = 0;
    for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return Math.max(0, n - 1);
  }
  function parseXlsxOffline(buf) {
    return readZipMap(buf, ["xl/sharedstrings.xml", /^xl\\/worksheets\\/sheet\\d+\\.xml$/]).then(function (files) {
      var dp = new DOMParser(), shared = [];
      if (files["xl/sharedstrings.xml"]) {
        var sdoc = dp.parseFromString(files["xl/sharedstrings.xml"], "application/xml");
        var sis = sdoc.getElementsByTagName("si");
        for (var i = 0; i < sis.length; i++) {
          var ts = sis[i].getElementsByTagName("t"), txt = "";
          for (var j = 0; j < ts.length; j++) txt += ts[j].textContent || "";
          shared.push(txt);
        }
      }
      var sheetKeys = Object.keys(files).filter(function (k) { return /^xl\\/worksheets\\/sheet\\d+\\.xml$/.test(k); }).sort();
      for (var s = 0; s < sheetKeys.length; s++) {
        var doc = dp.parseFromString(files[sheetKeys[s]], "application/xml");
        var rowEls = doc.getElementsByTagName("row"), rows = [];
        for (var r = 0; r < rowEls.length; r++) {
          var cEls = rowEls[r].getElementsByTagName("c"), rowArr = [];
          for (var c = 0; c < cEls.length; c++) {
            var cel = cEls[c], tp = cel.getAttribute("t") || "", ref = cel.getAttribute("r") || "";
            var ci = ref ? colRefToIdx(ref) : c;
            var val = "";
            if (tp === "s") {
              var vEl = cel.getElementsByTagName("v")[0];
              val = vEl ? (shared[Number(vEl.textContent)] || "") : "";
            } else if (tp === "inlineStr") {
              var it = cel.getElementsByTagName("t")[0];
              val = it ? (it.textContent || "") : "";
            } else {
              var v2 = cel.getElementsByTagName("v")[0];
              val = v2 ? (v2.textContent || "") : "";
            }
            while (rowArr.length <= ci) rowArr.push("");
            rowArr[ci] = val;
          }
          if (rowArr.some(Boolean)) rows.push(rowArr);
        }
        var found = impFromTable(rows);
        if (found.length) return { names: found, warnings: [] };
      }
      return { names: [], warnings: [] };
    });
  }
  function parseCsvText(txt) {
    var first = (txt.split(/\\r?\\n/)[0] || "");
    var sep = (first.split(";").length >= first.split(",").length) ? ";" : ",";
    var rows = txt.split(/\\r?\\n/).map(function (ln) {
      return ln.split(sep).map(function (c) { return c.replace(/^"|"$/g, "").trim(); });
    }).filter(function (r) { return r.some(Boolean); });
    return impFromTable(rows);
  }
  function parseDocxOffline(buf) {
    return readZipMap(buf, ["word/document.xml"]).then(function (files) {
      var xml = files["word/document.xml"];
      if (!xml) throw new Error("Não foi possível ler o conteúdo interno deste arquivo .docx.");
      var doc = new DOMParser().parseFromString(xml, "application/xml");
      function textOf(node) {
        var out = [];
        (function walk(el) {
          for (var i = 0; i < el.childNodes.length; i++) {
            var ch = el.childNodes[i];
            if (ch.nodeType === 1) {
              var ln = ch.localName || ch.tagName.replace(/^.*:/, "");
              if (ln === "t") out.push(ch.textContent || "");
              else if (ln === "tab") out.push("\\t");
              else if (ln === "br" || ln === "cr") out.push("\\n");
              else walk(ch);
            }
          }
        })(node);
        return out.join("").trim();
      }
      var allEls = doc.getElementsByTagName("*"), collected = [], paras = [];
      for (var i = 0; i < allEls.length; i++) {
        var el = allEls[i], ln = el.localName || el.tagName.replace(/^.*:/, "");
        if (ln === "tbl") {
          var rows = [];
          for (var r = 0; r < el.children.length; r++) {
            var tr = el.children[r];
            if ((tr.localName || tr.tagName.replace(/^.*:/, "")) !== "tr") continue;
            var cells = [];
            for (var c = 0; c < tr.children.length; c++) {
              var tc = tr.children[c];
              if ((tc.localName || tc.tagName.replace(/^.*:/, "")) !== "tc") continue;
              cells.push(textOf(tc).replace(/\\n+/g, " "));
            }
            if (cells.some(Boolean)) rows.push(cells);
          }
          collected = collected.concat(impFromTable(rows));
        } else if (ln === "p") {
          var t = textOf(el);
          if (t) t.split("\\n").forEach(function (s) { if (s.trim()) paras.push(s.trim()); });
        }
      }
      if (collected.length) return { names: impDedupe(collected), warnings: [] };
      return { names: impFromLines(paras), warnings: [] };
    });
  }
  function parsePdfOffline(buf) {
    var bytes = new Uint8Array(buf), latin = new TextDecoder("latin1").decode(bytes);
    var streamRe = /<<([\\s\\S]*?)>>\\s*stream\\r?\\n/g, m, jobs = [], cmap = Object.create(null);
    function decByte(b) {
      var map = { 0x80:0x20ac,0x82:0x201a,0x83:0x0192,0x84:0x201e,0x85:0x2026,0x91:0x2018,0x92:0x2019,0x93:0x201c,0x94:0x201d,0x95:0x2022,0x96:0x2013,0x97:0x2014 };
      return String.fromCharCode(map[b] || b);
    }
    function decLit(s) {
      var o = "";
      for (var i = 0; i < s.length; i++) {
        if (s[i] === "\\\\" && i + 1 < s.length) {
          var nx = s[i + 1];
          if (nx >= "0" && nx <= "7") {
            var oct = nx, st = 1;
            if (s[i + 2] >= "0" && s[i + 2] <= "7") { oct += s[i + 2]; st = 2; if (s[i + 3] >= "0" && s[i + 3] <= "7") { oct += s[i + 3]; st = 3; } }
            o += decByte(parseInt(oct, 8)); i += st;
          } else { o += nx === "n" ? "\\n" : nx === "r" ? "\\r" : nx === "t" ? "\\t" : nx; i++; }
        } else o += decByte(s.charCodeAt(i) & 0xff);
      }
      return o;
    }
    function decHex(h) {
      var cl = h.replace(/\\s+/g, "").toUpperCase(), o = "", hit = false;
      for (var i = 0; i < cl.length; ) {
        var k4 = cl.slice(i, i + 4), k2 = cl.slice(i, i + 2);
        if (k4.length === 4 && cmap[k4]) { o += cmap[k4]; i += 4; hit = true; }
        else if (k2.length === 2 && cmap[k2]) { o += cmap[k2]; i += 2; hit = true; }
        else i += 2;
      }
      if (hit) return o;
      var bs = [];
      for (var b = 0; b + 1 < cl.length; b += 2) bs.push(parseInt(cl.slice(b, b + 2), 16));
      if (bs.length >= 2 && (bs[0] === 0 || (bs[0] === 0xfe && bs[1] === 0xff))) {
        var u = "", st = (bs[0] === 0xfe && bs[1] === 0xff) ? 2 : 0;
        for (var j = st; j + 1 < bs.length; j += 2) u += String.fromCharCode((bs[j] << 8) | bs[j + 1]);
        return u;
      }
      return bs.map(decByte).join("");
    }
    while ((m = streamRe.exec(latin)) !== null) {
      var dict = m[1], st = m.index + m[0].length, en = latin.indexOf("endstream", st);
      if (en < 0) continue;
      while (en > st && (bytes[en - 1] === 10 || bytes[en - 1] === 13)) en--;
      var sl = bytes.subarray(st, en);
      if (/\\/FlateDecode\\b/.test(dict)) {
        jobs.push(inflateBytes(sl, "deflate").catch(function () { return inflateBytes(sl, "deflate-raw"); }).then(function (u) {
          return new TextDecoder("latin1").decode(u);
        }).catch(function () { return ""; }));
      } else if (!/\\/DCTDecode|\\/JPXDecode/.test(dict)) {
        jobs.push(Promise.resolve(new TextDecoder("latin1").decode(sl)));
      }
    }
    return Promise.all(jobs).then(function (contents) {
      var pageStreams = [];
      contents.forEach(function (c) {
        if (!c) return;
        if (c.indexOf("beginbfchar") >= 0 || c.indexOf("beginbfrange") >= 0) {
          var bf = /beginbfchar([\\s\\S]*?)endbfchar/g, bfm;
          while ((bfm = bf.exec(c)) !== null) {
            var pr = /<([0-9a-fA-F]+)>\\s*<([0-9a-fA-F]+)>/g, pm;
            while ((pm = pr.exec(bfm[1])) !== null) cmap[pm[1].toUpperCase()] = decHex(pm[2]);
          }
          var br = /beginbfrange([\\s\\S]*?)endbfrange/g, brm;
          while ((brm = br.exec(c)) !== null) {
            var rr = /<([0-9a-fA-F]+)>\\s*<([0-9a-fA-F]+)>\\s*<([0-9a-fA-F]+)>/g, rm;
            while ((rm = rr.exec(brm[1])) !== null) {
              var s0 = parseInt(rm[1], 16), e0 = parseInt(rm[2], 16), d0 = parseInt(rm[3], 16), w0 = rm[1].length;
              for (var cd = s0; cd <= e0 && cd - s0 < 512; cd++, d0++) {
                var ky = cd.toString(16).toUpperCase();
                while (ky.length < w0) ky = "0" + ky;
                cmap[ky] = String.fromCharCode(d0);
              }
            }
          }
        } else if (c.indexOf("BT") >= 0 && (c.indexOf("Tj") >= 0 || c.indexOf("TJ") >= 0)) {
          pageStreams.push(c);
        }
      });
      var rows = [];
      pageStreams.forEach(function (cnt) {
        var buckets = Object.create(null), bt = /BT([\\s\\S]*?)ET/g, bm;
        while ((bm = bt.exec(cnt)) !== null) {
          var blk = bm[1], x = 0, y = 0;
          var tm = blk.match(/(-?\\d+(?:\\.\\d+)?)\\s+(-?\\d+(?:\\.\\d+)?)\\s+(-?\\d+(?:\\.\\d+)?)\\s+(-?\\d+(?:\\.\\d+)?)\\s+(-?\\d+(?:\\.\\d+)?)\\s+(-?\\d+(?:\\.\\d+)?)\\s+Tm/);
          if (tm) { x = parseFloat(tm[5]); y = parseFloat(tm[6]); }
          else { var td = blk.match(/(-?\\d+(?:\\.\\d+)?)\\s+(-?\\d+(?:\\.\\d+)?)\\s+T[dD]/); if (td) { x = parseFloat(td[1]); y = parseFloat(td[2]); } }
          var ops = /\\(((?:\\\\.|[^\\\\()])*)\\)\\s*Tj|<([0-9a-fA-F\\s]+)>\\s*Tj|\\[([\\s\\S]*?)\\]\\s*TJ/g, om, parts = [];
          while ((om = ops.exec(blk)) !== null) {
            if (om[1] !== undefined) parts.push(decLit(om[1]));
            else if (om[2] !== undefined) parts.push(decHex(om[2]));
            else if (om[3] !== undefined) {
              var inn = /\\(((?:\\\\.|[^\\\\()])*)\\)|<([0-9a-fA-F\\s]+)>/g, im;
              while ((im = inn.exec(om[3])) !== null) parts.push(im[1] !== undefined ? decLit(im[1]) : decHex(im[2]));
            }
          }
          var tx = parts.join("").trim();
          if (!tx) continue;
          var yb = String(Math.round(y / 3) * 3);
          if (!buckets[yb]) buckets[yb] = [];
          buckets[yb].push({ x: x, t: tx });
        }
        Object.keys(buckets).map(Number).sort(function (a, b) { return b - a; }).forEach(function (yk) {
          var row = buckets[String(yk)].sort(function (a, b) { return a.x - b.x; }).map(function (it) { return it.t; });
          if (row.length) rows.push(row);
        });
      });
      if (!rows.length) {
        return { names: [], warnings: ["Nenhum texto selecionável foi encontrado neste PDF. Se ele foi escaneado como imagem, salve em Word ou Excel."] };
      }
      var fromT = impFromTable(rows);
      if (fromT.length) return { names: fromT, warnings: [] };
      return { names: impFromLines(rows.map(function (r) { return r.join("  "); })), warnings: [] };
    });
  }
  function capImportedResult(res) {
    var warns = Array.isArray(res.warnings) ? res.warnings.slice() : [];
    var names = Array.isArray(res.names) ? res.names : [];
    if (names.length > MAX_EXTRACTED_NAMES) {
      names = names.slice(0, MAX_EXTRACTED_NAMES);
      warns.push("O arquivo continha mais de " + MAX_EXTRACTED_NAMES + " nomes; apenas os primeiros " + MAX_EXTRACTED_NAMES + " foram carregados.");
    }
    if (impIgnoredTitles > 0) {
      warns.push(impIgnoredTitles === 1
        ? "1 linha ignorada por parecer título ou cabeçalho do documento (ex.: nome da escola, turma ou 'relação de alunos')."
        : impIgnoredTitles + " linhas ignoradas por parecerem título ou cabeçalho do documento (ex.: nome da escola, turma ou 'relação de alunos').");
    }
    return { names: names, sourceLabel: res.sourceLabel, fileName: res.fileName, warnings: warns };
  }

  function parseOfflineStudentFile(file) {
    // Zera o contador de títulos ignorados a cada novo arquivo.
    impIgnoredTitles = 0;
    impSeenTitles = {};
    var name = file.name || "arquivo", ext = (name.split(".").pop() || "").toLowerCase();
    if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
      return Promise.reject(new Error("O arquivo excede o limite máximo de 10 MB. Divida ou reduza o arquivo antes de importar."));
    }
    return file.arrayBuffer().then(function (buf) {
      var u8 = new Uint8Array(buf);
      if (ext === "xlsx") return parseXlsxOffline(buf).then(function (r) { return capImportedResult({ names: r.names, sourceLabel: "Excel", fileName: name, warnings: r.warnings }); });
      if (ext === "csv") {
        var t = new TextDecoder("utf-8").decode(u8);
        if (t.indexOf("\\ufffd") >= 0) t = new TextDecoder("latin1").decode(u8);
        var rawLines = t.split(/\\r?\\n/);
        var csvWarns = [];
        if (rawLines.length > MAX_IMPORT_ROWS) {
          rawLines = rawLines.slice(0, MAX_IMPORT_ROWS);
          csvWarns.push("Arquivo grande: leitura limitada às primeiras " + MAX_IMPORT_ROWS + " linhas.");
        }
        return capImportedResult({ names: parseCsvText(rawLines.join("\\n")), sourceLabel: "Excel/CSV", fileName: name, warnings: csvWarns });
      }
      if (ext === "xls") {
        var txt = new TextDecoder("utf-8").decode(u8);
        if (txt.indexOf("\\ufffd") >= 0) txt = new TextDecoder("latin1").decode(u8);
        if (txt.indexOf("<Row") >= 0 || txt.indexOf("<tr") >= 0 || txt.indexOf("<TR") >= 0) {
          var dp = new DOMParser();
          var rows = [];
          if (txt.indexOf("<Row") >= 0) {
            var xdoc = dp.parseFromString(txt, "application/xml"), rEls = xdoc.getElementsByTagName("Row");
            for (var i = 0; i < Math.min(rEls.length, MAX_IMPORT_ROWS); i++) {
              var dEls = rEls[i].getElementsByTagName("Data"), ra = [];
              for (var j = 0; j < dEls.length; j++) ra.push((dEls[j].textContent || "").trim());
              if (ra.some(Boolean)) rows.push(ra);
            }
          } else {
            var hdoc = dp.parseFromString(txt, "text/html"), trs = hdoc.getElementsByTagName("tr");
            for (var k = 0; k < Math.min(trs.length, MAX_IMPORT_ROWS); k++) {
              var tds = trs[k].querySelectorAll("td,th"), ra2 = [];
              for (var l = 0; l < tds.length; l++) ra2.push((tds[l].textContent || "").trim());
              if (ra2.some(Boolean)) rows.push(ra2);
            }
          }
          return capImportedResult({ names: impFromTable(rows), sourceLabel: "Excel", fileName: name, warnings: [] });
        }
        return { names: [], sourceLabel: "Excel", fileName: name, warnings: ["Planilhas .xls antigas (Excel 97-2003) precisam ser salvas como .xlsx ou .csv no Excel para importar no modo portátil."] };
      }
      if (ext === "docx" || (u8[0] === 0x50 && u8[1] === 0x4b && ext === "doc")) {
        return parseDocxOffline(buf).then(function (r) { return capImportedResult({ names: r.names, sourceLabel: "Word", fileName: name, warnings: r.warnings }); });
      }
      if (ext === "rtf" || ext === "doc" || ext === "txt") {
        var s = new TextDecoder("utf-8").decode(u8);
        if (s.indexOf("\\ufffd") >= 0) s = new TextDecoder("latin1").decode(u8);
        if (ext === "rtf" || s.trim().indexOf("{\\\\rtf") === 0) {
          var rtf = new TextDecoder("latin1").decode(u8)
            .replace(/\\\\u(-?\\d+)\\??/g, function (_, c) { var n = Number(c); return String.fromCharCode(n < 0 ? n + 65536 : n); })
            .replace(/\\\\'([0-9a-fA-F]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
            .replace(/\\\\(?:par|line|row)\\b\\s?/g, "\\n").replace(/\\\\(?:cell|tab)\\b\\s?/g, "\\t")
            .replace(/\\\\[a-zA-Z]+-?\\d*\\s?/g, "").replace(/[{}]/g, "");
          return capImportedResult({ names: impFromLines(rtf.split(/\\r?\\n/).slice(0, MAX_IMPORT_ROWS)), sourceLabel: "Word", fileName: name, warnings: [] });
        }
        if (ext === "doc") {
          var cand = [], cur = "";
          for (var p = 0; p + 1 < u8.length; p += 2) {
            var cd = u8[p] | (u8[p + 1] << 8);
            if ((cd >= 32 && cd <= 126) || (cd >= 192 && cd <= 255)) cur += String.fromCharCode(cd);
            else { if (cur.trim().length >= 5) cand.push(cur.trim()); cur = ""; }
          }
          var lMatches = new TextDecoder("latin1").decode(u8).match(/[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ\\s'.,-]{4,90}/g) || [];
          return capImportedResult({ names: impFromLines(cand.concat(lMatches).slice(0, MAX_IMPORT_ROWS)), sourceLabel: "Word", fileName: name, warnings: ["Arquivo .doc antigo lido em modo compatibilidade. Salve como .docx se preferir."] });
        }
        return capImportedResult({ names: impFromLines(s.split(/\\r?\\n/).slice(0, MAX_IMPORT_ROWS)), sourceLabel: "Texto", fileName: name, warnings: [] });
      }
      if (ext === "pdf") {
        return parsePdfOffline(buf).then(function (r) { return capImportedResult({ names: r.names, sourceLabel: "PDF", fileName: name, warnings: r.warnings }); });
      }
      throw new Error("Formato não suportado. Use Excel (.xlsx, .xls, .csv), Word (.docx, .doc, .rtf) ou PDF (.pdf).");
    });
  }

  function showFatalRenderError(errMsg) {
    var shell = document.getElementById("app-shell");
    if (!shell) return;
    shell.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f1f5f9">' +
        '<div style="max-width:520px;width:100%;background:#fff;border:1px solid #fecaca;border-radius:12px;padding:24px;box-shadow:0 12px 30px rgba(15,23,42,.1)">' +
          '<h2 style="margin:0 0 8px;font-size:18px;color:#991b1b">Ocorreu um erro ao exibir o aplicativo. Seus dados não foram apagados.</h2>' +
          '<p style="margin:0 0 12px;font-size:13px;color:#475569;line-height:1.5">Você pode tentar novamente ou exportar um backup completo (.json) dos seus registros agora.</p>' +
          (errMsg ? '<div style="margin:0 0 14px;padding:8px 10px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;font-family:monospace;font-size:12px;color:#475569;word-break:break-word">' + esc(errMsg) + '</div>' : '') +
          '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
            '<button type="button" id="fatal-retry-btn" class="btn btn-primary">Tentar novamente</button>' +
            '<button type="button" id="fatal-export-btn" class="btn btn-secondary">Exportar backup agora</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    var rb = document.getElementById("fatal-retry-btn");
    if (rb) rb.onclick = function () { location.reload(); };
    var eb = document.getElementById("fatal-export-btn");
    if (eb) eb.onclick = function () {
      var mir = readSyncMirrorSafe();
      var payload = (state.db && (state.db.classes.length || state.db.students.length)) ? state.db : (mir && mir.found ? mir.data : state.db);
      downloadFile(JSON.stringify(payload, null, 2), "application/json;charset=utf-8;", "docescolar-backup-emergencia-" + todayISO() + ".json");
    };
  }

  window.addEventListener("error", function (ev) {
    if (!document.getElementById("main-content")) {
      showFatalRenderError(ev && ev.message ? ev.message : "");
    }
  });

  try {
    mountShell();
    loadStoredDB(function () {
      try {
        fullRefresh();
      } catch (e) {
        showFatalRenderError(e && e.message ? e.message : String(e));
      }
    });
  } catch (e) {
    showFatalRenderError(e && e.message ? e.message : String(e));
  }
})();
</script>
</body>
</html>`;
}

export const PORTABLE_APP_VERSION = '1.4.0';

export function downloadPortableHtml(currentDb: SchoolDatabase): void {
  const html = buildPortableHtml(currentDb);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DocEscolar-Windows-v${PORTABLE_APP_VERSION}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

