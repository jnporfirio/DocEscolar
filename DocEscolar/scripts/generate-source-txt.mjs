// Gera public/docescolar-codigo-completo.txt com o código-fonte completo
// do projeto, no formato "===== ARQUIVO: <caminho> =====".
// Node puro, sem dependência nova. Rode com:
//   node scripts/generate-source-txt.mjs
// Ele roda sozinho antes de "npm run build" e "npm run dev" (prebuild/predev).
//
// O que entra: package.json, package-lock.json, tsconfig.json, vite.config.ts,
// index.html, metadata.json, .env.example, .gitignore, src/**, public/icon.svg,
// scripts/generate-source-txt.mjs e, na cópia Tauri, src-tauri/** (texto) e os
// arquivos .bat/.txt de ajuda.
// O que NÃO entra: node_modules, dist, .git, target, .env com chaves reais,
// o próprio .txt gerado, arquivos .zip e arquivos binários (png, ico etc.).
// Nenhum arquivo com dados de alunos entra: o projeto não guarda dados de
// alunos em arquivos (eles ficam só no navegador/IndexedDB do usuário).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'public', 'docescolar-codigo-completo.txt');

// Pastas que nunca entram no .txt.
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  'target',
  '.vscode',
  '.idea',
]);

// Arquivos que nunca entram no .txt.
const SKIP_FILES = new Set([
  'docescolar-codigo-completo.txt', // o próprio arquivo gerado
  'server.js', // artefato gerado pelo build, não é código-fonte
  '.DS_Store',
  'Thumbs.db',
]);

// Extensões de texto que entram no .txt. Todo o resto (png, ico, woff,
// pdf, zip etc.) é binário e fica de fora.
const TEXT_EXTENSIONS = new Set([
  '.json',
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.css',
  '.html',
  '.svg',
  '.txt',
  '.bat',
  '.md',
  '.toml',
  '.rs',
  '.example',
  '.gitignore',
  '.lock',
]);

// Arquivos sem extensão (ou dotfiles) que são texto e entram no .txt.
const TEXT_FILENAMES = new Set(['.gitignore', 'LICENSE', 'Dockerfile', 'Makefile']);

function isSkippedEnvFile(name) {
  // .env, .env.local, .env.production... têm chaves reais: nunca entram.
  // .env.example é só exemplo e pode entrar.
  return name === '.env' || (name.startsWith('.env.') && name !== '.env.example');
}

function walk(dir, out) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, out);
    } else if (entry.isFile()) {
      if (SKIP_FILES.has(entry.name)) continue;
      if (isSkippedEnvFile(entry.name)) continue;
      const ext = path.extname(entry.name).toLowerCase();
      const noExtTextFile = ext === '' && !entry.name.startsWith('.');
      if (!TEXT_EXTENSIONS.has(ext) && !TEXT_FILENAMES.has(entry.name) && !noExtTextFile) continue;
      const content = fs.readFileSync(full);
      // Segurança extra: se tiver byte nulo, é binário — fica de fora.
      if (content.includes(0)) continue;
      out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  }
}

function main() {
  const files = [];
  walk(root, files);
  files.sort();

  const lines = [];
  lines.push('DocEscolar v1.4.0 - Codigo-fonte completo do projeto');
  lines.push(`Gerado automaticamente em ${new Date().toISOString()} pelo script scripts/generate-source-txt.mjs`);
  lines.push('Use este arquivo como base. Nao recrie do zero.');
  lines.push(`Total de arquivos: ${files.length}`);
  lines.push('');

  for (const rel of files) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    lines.push(`===== ARQUIVO: ${rel} =====`);
    lines.push('');
    lines.push(content.replace(/\r\n/g, '\n').replace(/\s+$/, ''));
    lines.push('');
  }

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
  const sizeKb = Math.round(fs.statSync(outFile).size / 1024);
  console.log(
    `docescolar-codigo-completo.txt gerado: ${files.length} arquivos, ${sizeKb} KB -> ${path.relative(root, outFile)}`
  );
}

main();
