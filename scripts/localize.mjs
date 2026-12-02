import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const roots = [web, resolve(web, '../mobile')].filter((root) => existsSync(join(root, 'src/shared/i18n/catalogs')));
const args = process.argv.slice(2);
const target = args.find((arg) => arg.startsWith('--target='))?.split('=')[1] ?? 'fil';
if (!/^[a-z]{2,3}$/.test(target) || target === 'en') throw new Error('Use a two- or three-letter target language other than en.');

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function collect() {
  const messages = new Set();
  function add(node) {
    if (node && ts.isStringLiteralLike(node) && node.text.trim()) messages.add(node.text);
    if (node && ts.isConditionalExpression(node)) {
      add(node.whenTrue);
      add(node.whenFalse);
    }
  }
  for (const root of roots) {
    for (const path of sourceFiles(join(root, 'src'))) {
      const ast = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
      function visit(node) {
        if (ts.isCallExpression(node) && /^(t|setError|setNotice)$/.test(node.expression.getText(ast))) add(node.arguments[0]);
        if (ts.isNewExpression(node) && node.expression.getText(ast) === 'Error') add(node.arguments?.[0]);
        if (ts.isReturnStatement(node) && ts.isStringLiteralLike(node.expression ?? node)) add(node.expression);
        if (ts.isPropertyAssignment(node) && /^(label|header|description|title)$/.test(node.name.getText(ast))) add(node.initializer);
        if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          /fieldErrors\./.test(node.left.getText(ast))) add(node.right);
        if (ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Message') {
          for (const child of node.children) if (ts.isJsxText(child)) messages.add(child.getText(ast).trim());
        }
        ts.forEachChild(node, visit);
      }
      visit(ast);
    }
  }
  return [...messages].filter((key) => /[A-Za-z]{2}/.test(key)).sort();
}

const catalogPaths = roots.map((root) => join(root, 'src/shared/i18n/catalogs', target + '.json'));
const current = Object.assign({}, ...catalogPaths.map((path) => existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}));
const keys = collect();
const missing = keys.filter((key) => !current[key]);

if (args.includes('--source')) {
  console.log(JSON.stringify(Object.fromEntries(keys.map((key) => [key, key])), null, 2));
} else if (args.includes('--missing')) {
  console.log(JSON.stringify(missing, null, 2));
} else if (args.includes('--sync')) {
  const url = process.env.LABAPILOT_N8N_WEBHOOK;
  const token = process.env.LABAPILOT_N8N_TOKEN;
  if (!url || !token || new URL(url).protocol !== 'https:') throw new Error('Set the HTTPS LABAPILOT_N8N_WEBHOOK and LABAPILOT_N8N_TOKEN.');
  const additions = Object.create(null);
  const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join(' ');
  for (let offset = 0; offset < missing.length; offset += 30) {
    const messages = missing.slice(offset, offset + 30);
    const result = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: JSON.stringify({ source: 'en', target: target === 'fil' ? 'tl' : target, messages }),
    });
    if (!result.ok) throw new Error('n8n returned HTTP ' + result.status);
    const { translatedText } = await result.json();
    if (!Array.isArray(translatedText) || translatedText.length !== messages.length) {
      throw new Error('n8n returned the wrong number of translations.');
    }
    messages.forEach((message, index) => {
      const translation = translatedText[index];
      if (typeof translation !== 'string' || !translation.trim() || placeholders(message) !== placeholders(translation)) {
        throw new Error('Translation needs review for: ' + message);
      }
      additions[message] = translation;
    });
  }
  const output = Object.fromEntries(Object.entries({ ...current, ...additions }).sort(([a], [b]) => a.localeCompare(b)));
  if (args.includes('--apply')) {
    for (const path of catalogPaths) writeFileSync(path, JSON.stringify(output, null, 2) + '\n');
    console.log('Added ' + Object.keys(additions).length + ' messages. Review the catalog diff before shipping.');
  } else console.log(JSON.stringify(output, null, 2));
} else {
  console.log(target + ': ' + (keys.length - missing.length) + '/' + keys.length + ' source messages have translations.');
}
