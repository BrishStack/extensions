// Runs inside VS Code: asks it what a reader would see.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const vscode = require('vscode');

const uri = (file) => vscode.Uri.file(join(__dirname, file));
const ask = (command, ...args) => vscode.commands.executeCommand(command, ...args);
async function until(what, get) {
  for (let i = 0; i < 100; i++) {
    const value = await get();
    if (value) return value;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error(`Not seen in 5 seconds: ${what}`);
}
const open = async (file) => vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri(file)));
const after = (document, text) => document.positionAt(document.getText().indexOf(text) + text.length);
const labels = async (document, text) =>
  (await ask('vscode.executeCompletionItemProvider', document.uri, after(document, text))).items.map(
    ({ label }) => label,
  );
const hover = async (document, text) =>
  (await ask('vscode.executeHoverProvider', document.uri, after(document, text)))
    .flatMap(({ contents }) => contents.map(({ value }) => value))
    .join('\n');

const loaded = () => Object.keys(require.cache).some((file) => /[\\/]dist[\\/]help\.js$/.test(file));

const tests = {
  async 'does nothing in a project without our packages'() {
    const { document } = await open('other/page.html');
    await vscode.extensions.getExtension('brishstack.brishstack').activate();
    await new Promise((done) => setTimeout(done, 600));
    assert.deepEqual(vscode.languages.getDiagnostics(document.uri), []);
    assert.equal(await hover(document, 'bg-red'), '');
    assert.ok(!loaded(), 'the help is not loaded');
  },

  async 'marks only the misspelt class, and changes it'() {
    const { document } = await open('project/src/page.html');
    const [mistake, ...more] = await until('a mistake', () => {
      const found = vscode.languages.getDiagnostics(document.uri);
      return found.length && found;
    });
    assert.ok(loaded());
    assert.deepEqual([document.getText(mistake.range), more], ['flexx', []]);
    const [fix] = await ask('vscode.executeCodeActionProvider', document.uri, mistake.range);
    assert.equal(fix.title, 'Change to "flex"');
    await vscode.workspace.applyEdit(fix.edit);
    assert.ok(document.getText().includes('class="flex flexy mine'));
    await until('no mistake', () => !vscode.languages.getDiagnostics(document.uri).length);
    await ask('workbench.action.files.revert');
  },

  async 'suggests classes of ours and of the project, and icons'() {
    const { document } = await open('project/src/page.html');
    assert.ok((await labels(document, 'md:hover:bg-br')).includes('md:hover:bg-brand'));
    assert.ok((await labels(document, 'class="')).includes('ticket'));
    assert.ok((await labels(document, 'name="tra')).includes('trash'));
  },

  async 'explains a class and draws an icon'() {
    const { document } = await open('project/src/page.html');
    assert.match(await hover(document, 'text-br'), /color: var\(--color-brand\)/);
    assert.match(await hover(document, 'tick'), /padding: 1rem/);
    assert.match(await hover(document, 'name="tra'), /!\[trash\]\(data:image\/svg\+xml/);
    assert.equal(await hover(document, 'flexy mi'), '');
  },

  async 'colours a template as HTML, and its slots as a program'() {
    await open('project/src/view.js');
    const tokens = await ask('_workbench.captureSyntaxTokens', uri('project/src/view.js'));
    const scopes = (text, nth = 0) => tokens.filter(({ c }) => c === text)[nth]?.t ?? '';
    assert.match(scopes('button'), /entity\.name\.tag/);
    assert.match(scopes('disabled'), /entity\.other\.attribute-name/);
    // In a value without quotes, in one with quotes, and in the text.
    // Else a comment in a slot would be written as in HTML.
    const { document } = vscode.window.activeTextEditor;
    vscode.window.activeTextEditor.selection = new vscode.Selection(after(document, '  row'), after(document, '  row'));
    await ask('editor.action.commentLine');
    assert.match(document.getText(), /\/\/ row;/);
    await ask('workbench.action.files.revert');
    for (const name of ['busy', 'size', 'label']) assert.match(scopes(name, 1), /variable/, name);
    assert.match(scopes('after'), /variable/, 'the program goes on after the template');
  },

  async 'suggests tags and attributes in a template'() {
    const { document } = await open('project/src/view.js');
    const items = async (text) =>
      (await ask('vscode.executeCompletionItemProvider', document.uri, after(document, text), ' ')).items;
    const inTag = await items('<button ');
    const names = inTag.map(({ label }) => label);
    for (const name of ['type', 'onClick', 'onKeyDown', 'prop:', 'ref']) assert.ok(names.includes(name), name);
    assert.ok(!names.includes('onclick'));
    assert.ok(!names.includes('BrishStack'), 'no words of other files');
    assert.equal(inTag.find(({ label }) => label === 'onClick').insertText.value, 'onClick=\\${$0}');
    assert.ok((await items('<bu')).some(({ label }) => label === 'button'));
    assert.ok(!(await items('const busy')).some(({ label }) => label === 'prop:'));
  },

  async 'marks a slot that html refuses'() {
    const { document } = await open('project/src/view.js');
    const found = await until('a mistake', () => {
      const all = vscode.languages.getDiagnostics(document.uri).filter(({ source }) => source === 'BrishStack');
      return all.length && all;
    });
    assert.deepEqual(
      found.map(({ range, message }) => [document.getText(range), message]),
      [['${size}', 'A ${…} cannot be in an attribute name.']],
    );
  },

  async 'links a component to its guide'() {
    const { document } = await open('project/src/page.tsx');
    assert.match(
      await hover(document, '<Card.Ro'),
      /A box around one subject.* \[Guide of Card\]\(https:\/\/ui\.brishstack\.com\/docs\/card\)/,
    );
    assert.doesNotMatch(await hover(document, 'Root>Ca'), /Guide of/);
  },

  async 'links a name of the editor to its guide'() {
    const { document } = await open('project/src/write.tsx');
    assert.match(
      await hover(document, '=> <Edi'),
      /A block editor for a React app\. \[Guide of React\]\(https:\/\/editor\.brishstack\.com\/docs\/react\)/,
    );
    assert.match(await hover(document, 'html = render'), /editor\.brishstack\.com\/docs\/server\)/);
  },

  async 'inserts a block with its imports, in one step'() {
    const editor = await open('project/src/page.tsx');
    const { document } = editor;
    const before = document.getText();
    const place = after(document, '</Card.Root>\n');
    editor.selection = new vscode.Selection(place, place);
    await vscode.commands.executeCommand('type', { text: '    ' });
    await ask('brishstack.insertBlock', 'ui/badge');
    const text = document.getText();
    assert.match(text, /card';\nimport \{ Badge \} from '@brishstack\/ui\/badge';/);
    assert.match(text, /<\/Card\.Root>\n {4}<[\s\S]*<Badge/);
    await ask('undo');
    assert.equal(document.getText().replace(/^ {4}$/m, ''), before);
    await ask('workbench.action.files.revert');

    // With a state of its own it is a file of its own.
    await ask('brishstack.insertBlock', 'blocks/sign-in');
    const own = vscode.window.activeTextEditor.document;
    assert.deepEqual([own.isUntitled, own.languageId], [true, 'typescriptreact']);
    assert.match(own.getText(), /const signIn = async/);
    assert.equal(document.getText(), before);
    await ask('workbench.action.revertAndCloseActiveEditor');
  },

  async 'writes out a short word'() {
    const { document } = await open('project/src/page.tsx');
    const write = async (word) => {
      const place = after(document, '</Card.Root>\n');
      vscode.window.activeTextEditor.selection = new vscode.Selection(place, place);
      await ask('type', { text: `    ${word}` });
      await ask('editor.action.triggerSuggest');
      await new Promise((done) => setTimeout(done, 700));
      await ask('acceptSelectedSuggestion');
      return until(`what ${word} stands for`, () => !document.getText().includes(word) && document.getText());
    };
    const has = (text) => until(text, () => document.getText().includes(text));
    await write('bs-badg');
    await has("import { Badge } from '@brishstack/ui/badge';");
    await has('    <Badge');
    await ask('workbench.action.files.revert');
    const text = await write('bs-signal');
    assert.ok(text.includes("card';\nimport { signal } from '@brishstack/js';\n"), text);
    assert.ok(text.includes('    const [value, setValue] = signal(0);'), text);
    await ask('workbench.action.files.revert');
    const again = await write('bsf');
    assert.ok(again.includes("import { For } from '@brishstack/js';"), again);
    assert.ok(again.includes('    <For each={items()}>{(item) => <li>{item}</li>}</For>'), again);
    await ask('workbench.action.files.revert');
    const link = await write('bslink');
    assert.ok(link.includes("import { Link } from '@brishstack/router';"), link);
    assert.ok(link.includes('    <Link to="/">Text</Link>'), link);
    await ask('workbench.action.files.revert');
    // The project has no store.
    await ask('type', { text: 'bss' });
    assert.ok(!(await labels(document, 'bss')).includes('bsst'));
    await ask('workbench.action.files.revert');
    const { document: routes } = await open('project/src/shop/routes.tsx');
    const place = after(routes, "'About us' }),");
    vscode.window.activeTextEditor.selection = new vscode.Selection(place, place);
    await ask('type', { text: ' bsrt' });
    await ask('editor.action.triggerSuggest');
    await new Promise((done) => setTimeout(done, 700));
    await ask('acceptSelectedSuggestion');
    await until('a route', () => routes.getText().includes("'About us' }), route('/', { view: Page })"));
    assert.equal(routes.getText().match(/^import/gm).length, 2, 'what is imported is not imported again');
    await ask('workbench.action.files.revert');
    await open('project/src/page.tsx');
    assert.ok(!(await labels(document, '<Card')).some((label) => String(label).startsWith('bs-')));
  },

  async 'goes from a link to its page'() {
    const { document } = await open('project/src/shop/menu.tsx');
    const target = async (text) =>
      (await ask('vscode.executeDefinitionProvider', document.uri, after(document, text))).map((found) => {
        const { path } = found.targetUri ?? found.uri;
        return `${path.split('/').at(-1)}:${(found.targetRange ?? found.range).start.line + 1}`;
      });
    await until('the page', async () => String(await target('to="/teas')) === 'pages.tsx:3');
    assert.deepEqual(await target("to={'/"), ['pages.tsx:1']);
    // Its page is a file, one written in the route, and one that is not there.
    assert.deepEqual(await target("go('/rep"), ['reports.tsx:1']);
    assert.deepEqual(await target('to="/abo'), ['routes.tsx:9']);
    assert.deepEqual(await target('to="/non'), []);
  },

  async 'helps with the settings and blocks of a guide'() {
    const { document } = await open('project/docs/cups.md');
    const found = await until('the mistakes', () => {
      const all = vscode.languages.getDiagnostics(document.uri).filter(({ source }) => source === 'BrishStack');
      return all.length && all;
    });
    assert.deepEqual(
      found.map(({ range }) => document.getText(range)),
      ['home: maybe', 'from=./no.tsx'],
    );
    assert.deepEqual((await labels(document, '```tsx ')).slice(0, 3), ['live', 'live=frame', 'live=only']);
    assert.match(await hover(document, 'hei'), /206/);
    assert.match(await hover(document, 'tit'), /title of the page/);
    const [file] = await ask('vscode.executeDefinitionProvider', document.uri, after(document, 'from=../src/pa'));
    assert.match(file.targetUri.path, /project\/src\/page\.tsx$/);
    const { activeTextEditor: editor } = vscode.window;
    const write = async (place, text, asked = false) => {
      editor.selection = new vscode.Selection(place, place);
      await ask('type', { text });
      if (asked) await ask('editor.action.triggerSuggest');
      await new Promise((done) => setTimeout(done, 700));
      await ask('acceptSelectedSuggestion');
    };
    // The list comes by itself after a space.
    await write(after(document, 'left\n\n```tsx'), ' ');
    await until('a word', () => document.getText().includes('```tsx live\n'));
    await ask('workbench.action.files.revert');
    await write(after(document, 'home: maybe'), '\nd', true);
    await until('a setting', () => /^description: $/m.test(document.getText()));
    await ask('workbench.action.files.revert');
    const settings = vscode.workspace.getConfiguration('brishstack');
    await settings.update('press.enable', false, vscode.ConfigurationTarget.Global);
    await until('no mistakes', () => !vscode.languages.getDiagnostics(document.uri).length);
    await settings.update('press.enable', undefined, vscode.ConfigurationTarget.Global);
  },

  async 'sorts on command only'() {
    const editor = await open('project/src/page.html');
    await ask('brishstack.sortClasses');
    assert.ok(editor.document.getText().includes('class="ticket flex p-4"'));
    await ask('workbench.action.files.revert');
  },

  async 'learns a colour when a stylesheet is saved'() {
    const styles = await open('project/src/theme.css');
    const before = styles.document.getText();
    const { document } = await open('project/src/page.html');
    const write = (text) => vscode.workspace.fs.writeFile(uri('project/src/theme.css'), Buffer.from(text));
    try {
      await write(before.replace('--color-brand:', '--color-bravo: #fff; --color-brand:'));
      await until('the new colour', async () =>
        (await labels(document, 'md:hover:bg-br')).includes('md:hover:bg-bravo'),
      );
    } finally {
      await write(before);
    }
  },

  async 'can be switched off'() {
    const { document } = await open('project/src/page.html');
    const settings = vscode.workspace.getConfiguration('brishstack');
    await settings.update('css.enable', 'off', vscode.ConfigurationTarget.Global);
    await until('no mistakes', () => !vscode.languages.getDiagnostics(document.uri).length);
    assert.equal(await hover(document, 'text-br'), '');
    await settings.update('css.enable', undefined, vscode.ConfigurationTarget.Global);
  },
};

exports.run = async () => {
  let wrong = 0;
  const chosen = Object.entries(tests).filter(([name]) => name.includes(process.env.ONLY ?? ''));
  for (const [name, test] of chosen) {
    const start = performance.now();
    try {
      await test();
      console.log(`ok   ${name} (${Math.round(performance.now() - start)} ms)`);
    } catch (error) {
      wrong++;
      console.log(`FAIL ${name}\n${error.stack}`);
    }
  }
  if (wrong) throw new Error(`${wrong} of ${chosen.length} failed`);
};
