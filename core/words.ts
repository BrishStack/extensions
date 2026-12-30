// Short words such as `bs-card`, which are written out as code.
import type { Guide, Needed } from './guides.ts';
import { inText } from './templates.ts';

export interface Word {
  word: string;
  /** The same in fewer letters. */
  short: string;
  about: string;
  /** With `$1` where something is to be filled in, as VS Code has it. */
  code: string;
  imports: Needed[];
}

/** Both packages have a dialog. */
export const wordOf = ({ from, slug }: Guide): string => `bs-${slug}${from === 'primitives' ? '-primitive' : ''}`;

/** Where the word begins that is being typed, or null. */
export function wordAt(text: string, offset: number): number | null {
  const line = text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset).slice(-1000);
  const word = /(?:^|[\s>(){}[;,=])(b|bs[a-z]{0,6}|bs-[\w-]{0,100})$/.exec(line)?.[1];
  if (!word) return null;
  const before = line.slice(0, -word.length);
  // Somebody gives a new thing a name.
  if (/\b(?:const|let|var|function|class|interface|type|enum|namespace|as)\s+$|^\s*import\b[^'"]*$/.test(before))
    return null;
  // A string that is not closed yet.
  if (['"', "'"].some((quote) => before.split(quote).length % 2 === 0) || inText(text, offset)) return null;
  return offset - word.length;
}

/** The name of a component for a file, such as `OrderList` for `order-list.tsx`. */
export function nameOf(file: string): string {
  const [last = '', folder = ''] = file.split(/[\\/]/).toReversed();
  const base = last.replace(/\..*$/, '');
  const name = (base === 'index' ? folder : base)
    .split(/[^A-Za-z\d]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  return /^[A-Z]/.test(name) ? name : 'Name';
}

const RENDERABLE = { name: 'Renderable', local: 'Renderable', type: true };

/** Those of `js` for a language of VS Code. `name` is for a component. */
export function words(language: string, name: string): Word[] {
  const jsx = language.endsWith('react');
  const typed = language.startsWith('typescript');
  const from = (source: string, ...names: string[]): Needed[] => [
    { source, names: names.map((each) => ({ name: each, local: each })) },
  ];
  const js = (...names: string[]) => from('@brishstack/js', ...names);
  const router = (...names: string[]) => from('@brishstack/router', ...names);
  const withChildren = (...names: string[]): Needed[] => {
    const value = js(...names);
    return typed ? value.map((each) => ({ ...each, names: [...each.names, RENDERABLE] })) : value;
  };
  const make = (short: string, word: string, about: string, code: string, imports: Needed[]): Word => ({
    short,
    word: `bs-${word}`,
    about,
    code,
    imports,
  });

  const component = (start: string) =>
    jsx
      ? `export ${start} \${1:${name}}() {\n  return (\n    <div>\n      $0\n    </div>\n  );\n}`
      : `export ${start} \${1:${name}}() {\n  return html\`\n    <div>$0</div>\n  \`;\n}`;
  const html = jsx ? [] : from('@brishstack/web/html', 'html');
  const event = typed ? '(event: SubmitEvent & { currentTarget: HTMLFormElement })' : '(event)';
  const all = [
    make('bsc', 'component', 'A component', component('function'), html),
    make('bsce', 'component-default', 'A component, as the default export', component('default function'), html),
    make('bss', 'signal', 'A value that changes', 'const [${1:value}, ${2:setValue}] = signal(${3:0});', js('signal')),
    make('bsm', 'memo', 'A value worked out from others', 'const ${1:name} = memo(() => ${2:value()});', js('memo')),
    make('bse', 'effect', 'Runs again when what it reads changes', 'effect(() => {\n  $0\n});', js('effect')),
    make(
      'bsr',
      'resource',
      'A value that is loaded',
      'const [${1:data}] = resource(${2:load});',
      from('@brishstack/js/async', 'resource'),
    ),
    make(
      'bsst',
      'store',
      'Many values, with levels',
      'const [${1:state}, ${2:setState}] = store({ ${3:items: []} });',
      from('@brishstack/store', 'store'),
    ),
    make('bsrt', 'route', 'An address and its page', "route('/$1', { view: ${2:Page} })", router('route')),
    make(
      'bsrouter',
      'router',
      'All addresses of an app',
      "export const ${1:router} = createRouter({\n  routes: [\n    route('/', { view: ${2:Home} }),$0\n  ],\n});",
      router('createRouter', 'route'),
    ),
    make('bsmo', 'mount', 'Runs when the component is on the page', 'onMount(() => {\n  $0\n});', js('onMount')),
    make('bscl', 'cleanup', 'Runs when the component leaves', 'onCleanup(() => {\n  $0\n});', js('onCleanup')),
    make(
      'bssend',
      'send',
      'Reads a form when it is sent',
      `const \${1:send} = ${event} => {\n  event.preventDefault();\n  const data = new FormData(event.currentTarget);\n  $0\n};`,
      [],
    ),
  ];
  if (!jsx) return all;
  const props = typed ? 'props: { ${2:title}: ${3:string}; children?: Renderable }' : 'props';
  const children = typed ? 'props: { children?: Renderable }' : 'props';
  return [
    ...all,
    make(
      'bscp',
      'component-props',
      'A component with props',
      `export function \${1:${name}}(${props}) {\n  return (\n    <div>\n      {props.\${2:title}}\n      {props.children}$0\n    </div>\n  );\n}`,
      typed ? withChildren() : [],
    ),
    make(
      'bsctx',
      'context',
      'A value for all components below',
      `const \${1:Cart} = createContext({ \${2:name}: \${3:''} });\n\nexport function \${1:Cart}Provider(${children}) {\n  return <\${1:Cart}.Provider value={{ \${2:name}: \${3:''} }}>{props.children}</\${1:Cart}.Provider>;\n}\n\nexport const use\${1:Cart} = () => useContext(\${1:Cart});`,
      withChildren('createContext', 'useContext'),
    ),
    make(
      'bsf',
      'for',
      'Something for each of a list',
      '<For each={${1:items}()}>{(${2:item}) => <li>{${3:item}}</li>}</For>',
      js('For'),
    ),
    make(
      'bssh',
      'show',
      'Something that is there or not',
      '<Show when={${1:ready}()} fallback={<p>${2:Not yet}</p>}>\n  <p>${3:Ready}</p>\n</Show>',
      js('Show'),
    ),
    make(
      'bssw',
      'match',
      'One of many',
      '<Switch fallback={<p>${1:None}</p>}>\n  <Match when={${2:first}()}>\n    <p>${3:First}</p>\n  </Match>\n  <Match when={${4:second}()}>\n    <p>${5:Second}</p>\n  </Match>\n</Switch>',
      js('Match', 'Switch'),
    ),
    make('bslink', 'route-link', 'A link to a page', '<Link to="/$1">${2:Text}</Link>', router('Link')),
    make(
      'bsform',
      'form-plain',
      'A form, for the function of bssend',
      '<form onSubmit={${1:send}}>\n  <label>\n    ${2:Name}\n    <input name="${3:name}" required />\n  </label>\n  <button type="submit">${4:Save}</button>\n</form>',
      [],
    ),
  ];
}
