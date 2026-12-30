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
  for (const [name, test] of Object.entries(tests)) {
    const start = performance.now();
    try {
      await test();
      console.log(`ok   ${name} (${Math.round(performance.now() - start)} ms)`);
    } catch (error) {
      wrong++;
      console.log(`FAIL ${name}\n${error.stack}`);
    }
  }
  if (wrong) throw new Error(`${wrong} of ${Object.keys(tests).length} failed`);
};
