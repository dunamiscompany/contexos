// A lista de skills que entra em toda conversa tem orçamento. Rodar com
// `node --test testes/*.test.js`.
//
// Em 01/2027 as 120 descrições somavam 77 mil caracteres, e o Claude Code reserva
// 1% da janela pra lista inteira: as menos usadas chegavam só com o nome. O
// `verificar.js sistema` passou a cobrar um teto por descrição; estes testes
// provam que ele cobra na skill do produto e só avisa na que o usuário criou.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const RAIZ = path.resolve(__dirname, "..");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "contexos-descricoes-"));

let seq = 0;
function copia() {
  const dir = path.join(TMP, `ws-${++seq}`);
  fs.cpSync(RAIZ, dir, {
    recursive: true,
    filter: (src) => !path.relative(RAIZ, src).split(path.sep).some((p) => p === ".git" || p === "node_modules"),
  });
  return dir;
}

function sistema(cwd) {
  const r = spawnSync(process.execPath, [path.join(cwd, "scripts", "verificar.js"), "sistema"], { cwd, encoding: "utf8" });
  return { codigo: r.status, saida: r.stdout + r.stderr };
}

function alongar(arq, extra) {
  const t = fs.readFileSync(arq, "utf8");
  fs.writeFileSync(arq, t.replace(/(description: >\r?\n(?:[ \t]+.*\r?\n)*?)([ \t]+)(.*)(\r?\n---)/, `$1$2$3 ${extra}$4`));
}

test("as descrições do produto cabem no teto e a lista é medida", () => {
  const r = sistema(copia());
  assert.equal(r.codigo, 0, r.saida);
  assert.doesNotMatch(r.saida, /teto \d+/);
  const m = r.saida.match(/(\d+) nomes e descrições, ([\d.]+) caracteres \(média de (\d+) por descrição\)/);
  assert.ok(m, r.saida);
  assert.ok(Number(m[3]) <= 200, `média ${m[3]}`);
});

test("skill do produto com descrição acima do teto é erro", () => {
  const dir = copia();
  alongar(path.join(dir, ".claude/skills/carrossel/SKILL.md"), "frase que sobra ".repeat(12).trim());
  const r = sistema(dir);
  assert.notEqual(r.codigo, 0, r.saida);
  assert.match(r.saida, /✖ carrossel: description com \d+ caracteres \(teto 200\)/);
});

test("skill que o usuário criou só ganha o aviso", () => {
  const dir = copia();
  fs.mkdirSync(path.join(dir, "_memoria"));
  fs.writeFileSync(path.join(dir, "_memoria/empresa.md"), "# Empresa\n");
  fs.mkdirSync(path.join(dir, ".claude/skills/minha-rotina"));
  fs.writeFileSync(path.join(dir, ".claude/skills/minha-rotina/SKILL.md"),
    "---\nname: minha-rotina\ndescription: >\n  Faz a rotina da loja. " + "Detalhe a mais. ".repeat(15) +
    "Use quando disser \"rotina da loja\".\n---\n\nCorpo.\n");
  const r = sistema(dir);
  assert.match(r.saida, /· minha-rotina: description com \d+ caracteres \(teto 200\)/);
  assert.doesNotMatch(r.saida, /✖ minha-rotina: description/);
});
