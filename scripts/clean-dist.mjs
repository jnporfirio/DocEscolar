// Apaga a pasta dist/ antes de um build, para o build montar tudo
// do zero e não reaproveitar arquivos velhos. Node puro, sem
// dependência nova (o "rm -rf" do package.json não funciona no
// cmd do Windows). Rode com:
//   node scripts/clean-dist.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
if (fs.existsSync(distDir)) {
  fs.rmSync(distDir, { recursive: true, force: true });
  console.log('Pasta dist/ apagada.');
} else {
  console.log('Não havia pasta dist/ para apagar.');
}
