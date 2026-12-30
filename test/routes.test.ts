import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkAt, pick, routesIn } from '../core/routes.ts';

const FROM = "from '@brishstack/router';\n";
/** Each route as its whole path and what its page is read from. */
const list = (text: string) =>
  routesIn(FROM + text).map(({ whole, page }) => [whole, /^[\w./]*/.exec((FROM + text).slice(page ?? Infinity))?.[0]]);

test('reads routes that are objects, one in another', () => {
  const text = `
    route('/', { view: Shop, title: "Tom's (best", children: [
      route("/", { load: ({ view }) => ({ view: 1 }), view: Home }),
      // route('/old', { view: Old }),
      route('/teas/:id', { title: ({ tea }) => \`\${tea.name}, https://x.com\`, search: (q) => q.match(/[(/'"]/), view: Tea }),
    ] }),
    route('/reports', { lazy: () => import('./reports.js') }),
    route('/orders', { children: orderRoutes }),
    route('/text', { view: 'No such page' }),
    route('/wrapped', { view: memo(Tea) }), route('/one', { view: big ? A : B }),
    app.route('/not-ours', {}), route('named'), reroute('/no', {}),`;
  assert.deepEqual(list(text), [
    ['/', 'Shop'],
    ['/', 'Home'],
    ['/teas/:id', 'Tea'],
    ['/reports', './reports.js'],
    ['/orders', ''],
    ['/text', ''],
    ['/wrapped', ''],
    ['/one', ''],
  ]);
});

test('reads routes that are tags, in each framework', () => {
  assert.deepEqual(
    list(`<Router><Route path="/account" view={Account} title={() => a > b}>
      Don't (stop
      <Route path="/" view={Orders} />
      <Route
        // Signed out. It's "here
        before={({ x }) => { throw x; }}
        path={'/address'}
        view={Address}
      />
      {/* <Route path="/old" view={Old} /> */}
    </Route>
    <Route path="/:id" lazy={reports}></Route><Route path="/last" view={() => <p>/</p>} /></Router>`),
    [
      ['/account', 'Account'],
      ['/account', 'Orders'],
      ['/account/address', 'Address'],
      ['/:id', 'reports'],
      ['/last', ''],
    ],
  );
  assert.deepEqual(
    list(
      '<Route path="/" :view="Layout"><!-- <Route path="/old"> --><Route path="/a" :load="() => 1" :view="Home" /></Route>',
    ),
    [
      ['/', 'Layout'],
      ['/a', 'Home'],
    ],
  );
  assert.deepEqual(
    list('template: `<bs-route path="/b" [view]="layout"><bs-route path="/a" [view]="home" /></bs-route>`, x: 1'),
    [
      ['/b', 'layout'],
      ['/b/a', 'home'],
    ],
  );
});

test('leaves the routes of other packages alone', () => {
  assert.deepEqual(routesIn(`import { Route } from 'react-router';\n<Route path="/a" element={<A />} />`), []);
});

test('is not lost in a file that is not finished, or made to be slow', () => {
  assert.deepEqual(list(`route('/a', { view: A `), [['/a', 'A']]);
  assert.deepEqual(list('<Route path="/a" view={A}'), [['/a', 'A']]);
  assert.deepEqual(list(`]})} route('/b', { view: B })`), [['/b', 'B']]);
  for (const part of [
    '<Route ',
    "route('/a',{",
    '/',
    "'",
    '/[',
    '<!--',
    '\\`',
    '(',
    '`${',
    '</Route>',
    ' '.repeat(50),
  ]) {
    const start = performance.now();
    routesIn(`${FROM}\`${part.repeat(400_000 / part.length)}`);
    const time = performance.now() - start;
    assert.ok(time < 1500, `${part}: ${Math.round(time)} ms`);
  }
});

test('finds the path of a link', () => {
  const at = (text: string) => {
    const offset = text.indexOf('|');
    const found = linkAt(text.replace('|', ''), offset);
    return found && [found.path, text.replace('|', '').slice(found.start, found.end)];
  };
  const tea = ['/teas/:id', '/teas/:id'];
  assert.deepEqual(at('<Link to="/te|as/:id" params={{ id }}>'), tea);
  assert.deepEqual(at("<Link to={'|/teas/:id'}>"), tea);
  assert.deepEqual(at('<a bsLink="/teas/:id|">'), tea);
  for (const call of ['router.go', 'useRouter().href', 'router.preload', 'throw redirect'])
    assert.deepEqual(at(`${call}('/teas|/:id', { params })`), tea, call);
  assert.deepEqual(at('router.go(\n  "/teas|/:id",\n)'), tea);
  for (const none of [
    '<Link |to="/teas">',
    '<Link to="/teas"| x>',
    '<a href="/te|as">',
    '<Link to="te|as">',
    '<x data-to="/te|as">',
    'forgo("/te|as")',
    'import("/te|as")',
  ])
    assert.equal(at(none), null, none);
});

test('chooses the page of a path', () => {
  const routes = (text: string) => routesIn(FROM + text);
  const pages = (path: string, ...texts: string[]) =>
    pick(path, texts.map(routes)).map(({ file, route }) => `${file} ${route.whole} ${route.page !== undefined}`);
  const shop = `route('/', { view: Shop, children: [route('/', { view: Home }), route('/teas', { view: Teas })] })`;
  // The innermost one is the page, and the others are around it.
  assert.equal(pick('/', [routes(shop)]).length, 1);
  assert.equal((FROM + shop).slice(pick('/', [routes(shop)])[0]?.route.page).slice(0, 4), 'Home');
  assert.deepEqual(pages('/teas', shop), ['0 /teas true']);
  assert.deepEqual(pages('/tea', shop), []);
  // The routes of a part of the site may be in a file of their own.
  const parts = [
    `createRouter(route('/', { view: Home })); route('/orders', { children: orderRoutes })`,
    `[route('/', { view: All }), route('/new', { view: New })]`,
  ];
  assert.deepEqual(pages('/orders/new', ...parts), ['1 /new true']);
  assert.deepEqual(pages('/orders', ...parts), ['0 /orders false']);
  assert.deepEqual(pages('/orders/renew', ...parts), []);
  assert.deepEqual(pages('/', ...parts), ['0 / true']);
  // Nothing is at `/teapots`.
  assert.deepEqual(pages('/teapots/new', ...parts), []);
  // With two that fit, the one that says more.
  assert.deepEqual(pages('/a/b/new', `route('/a'), route('/new')`, `route('/b', { children: [route('/new')] })`), [
    '1 /b/new false',
  ]);
});
