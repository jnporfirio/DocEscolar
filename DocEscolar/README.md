# DocEscolar — Controle de Documentação Escolar

**Versão 1.4.0 — feito por Jonathan Porfírio**

## O que é

O DocEscolar é um programa para a secretaria da escola controlar
a documentação dos alunos, turma por turma.

Com ele você consegue:

- Cadastrar turmas e alunos, com número do diário
- Marcar quais documentos cada aluno já entregou, com data e hora
- Registrar ocorrências dos alunos
- Marcar os alunos que precisam de suporte pedagógico
- Importar a lista de alunos de arquivos Excel, Word, PDF, CSV e outros
- Exportar tudo para Excel, CSV, PDF e backup (.json)
- Usar do ano de 2027 até 2040

## Seus dados ficam com você

Os dados dos alunos ficam guardados **só no seu computador**,
dentro do programa. Nada é enviado para a internet.
Ao fechar o programa, ele pergunta se você quer salvar um backup
antes de fechar — e, se você não salvar, os dados são apagados
do computador. Guarde o backup num lugar seguro.

## Como usar

### 1. No navegador

Você precisa do Node.js instalado (versão LTS, baixe em
https://nodejs.org).

Dentro da pasta do projeto, abra o terminal e rode:

```
npm ci
npm run dev
```

Depois abra no navegador o endereço que aparecer na tela
(normalmente `http://localhost:3000`).

Para montar a versão pronta para usar, rode:

```
npm run build
```

### 2. Como programa do Windows (.exe leve)

O DocEscolar também vira um `.exe` leve, de uns 5 a 10 MB,
usando o Tauri. Ele usa o navegador que já vem no Windows
(WebView2), e não leva um navegador inteiro junto.

No Windows, é só dar dois cliques no arquivo:

```
GERAR-EXE-LEVE.bat
```

Ele instala o que falta (Rust, na primeira vez), monta o
programa e cria o arquivo `DocEscolar.exe` na pasta
`src-tauri/target/release/`.

O passo a passo simples está no arquivo `LEIA-ME-EXE-LEVE.txt`.

Para gerar o `.exe` na mão, os comandos são:

```
npm ci
npm run build
npx tauri build
```

## Como ajudar

Achou um erro? Tem uma ideia? Abra uma *issue* aqui no GitHub
ou mande uma sugestão. Toda ajuda é bem-vinda.

## Licença

Este projeto usa a licença MIT. Veja o arquivo `LICENSE`.
Você pode usar, copiar e mudar o código à vontade, desde que
mantenha o aviso da licença.
