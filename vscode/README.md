# BrishStack

BrishStack inside your editor: suggestions, previews, checks and quick fixes for the [BrishStack](https://brishstack.com) libraries that your project uses.

One extension for all of them. It looks at your `package.json` and turns on only the parts for what it finds. In any other project it does nothing but colour `html` templates.

> **This is an early preview.** The BrishStack libraries are on npm since 31 December 2026, as `0.1`. Until `1.0.0`, names in them can still change.

![The list of suggestions after hover:bg-, with a square in each colour, the project's own first](images/suggestions.png)

## What it does

| Library | Help | |
| --- | --- | --- |
| `css` | Class suggestions, the CSS of a class, colours, misspelt classes, sorting | works now |
| `icons` | Pictures of icons | works now |
| `js` | Colours, suggestions and mistakes inside `html` templates | works now |
| `ui`, `primitives` | Guides when you point at a component, and ready blocks to insert | works now |
| `router` | From a link to its page | works now |
| `editor` | Guides when you point at `Editor`, `block` and the others | works now |
| `press` | Help with page settings and code blocks in guides | works now |

What your editor already knows from TypeScript, such as the props of a component, is not done twice.

### Styles: `@brishstack/css`

- **Suggestions** for classes, also after `md:` and `hover:`. Your own colours, classes and variants are in the list.
- **The CSS of a class** when you point at it.
- **A small square** with the colour before each class that sets one.
- **Misspelt classes** get a line under them, and a quick fix: `flexx` → `flex`. Classes of your own are left alone.
- **Sort Classes**, a command. It sorts what is selected, or the whole file. It never runs by itself. A list with code in it stays as it is.

![A box with the CSS of the class hover:bg-honey](images/css.png)

![A line under flexx, and the quick fix: Change to "flex"](images/mistake.png)

It reads your colours and classes from the stylesheet that has `@import "@brishstack/css"`, and learns new ones when you save it. With more than one, it takes the nearest to your file.

### Icons: `@brishstack/icons`

- **A picture of the icon** when you point at its name, and beside the names in the list for `<bs-icon name="">`.

![The icon shopping-bag, drawn above its name](images/icon.png)

### Templates: `@brishstack/web`

Inside `` html`…` ``, for projects of `js` without JSX:

- **Colours**, as in an HTML file.
- **Tags and attributes** in the list, with `onClick=${…}` for events, and what only `html` has, such as `ref` and `prop:`.
- **A `${…}` in a wrong place** gets a line under it, which says why. `html` would refuse it when the page runs.

![A template in the colours of HTML, a line under a value in a wrong place, and onClick in the list](images/template.png)

### Components: `@brishstack/ui` and `@brishstack/primitives`

- **What a component is for**, in one sentence, with a link to its guide, when you point at its name.
- **Insert a Block**, a command. Choose a part of a page, a layout or a component. It goes in where the cursor is, with the imports it needs. One that has code of its own around the markup, or whose names already mean something else in your file, opens in a new TSX file instead.

![The name Button with a sentence about it and a link to its guide](images/guide.png)

![The list of blocks: Sign in, A table with filters, Settings and more](images/blocks.png)

### Text editor: `@brishstack/editor`

- **What a name is for**, such as `Editor`, `block` or `renderHtml`, in one sentence with a link to its guide, when you point at it. `<Editor>` leads to the guide of your framework. This works in JavaScript and TypeScript files, also for React, Preact, Solid and Angular, but not inside `.vue` and `.svelte` files yet.

### Links: `@brishstack/router`

- **From a link to its page.** Hold Ctrl (Cmd on a Mac) and click the path, or press F12 on it. The file of the page opens. A page that is written inside its route opens there.

It works in `<Link to="/teas/:id">`, `<a bsLink="…">`, `router.go('…')`, `.href('…')`, `.preload('…')` and `redirect('…')`, and with routes that are objects or tags.

### Guides: `@brishstack/press`

In the Markdown files of a project that has `press` in its `package.json`:

- **Words for a code block**, such as `live` and `height`, in a list when you type a space after the language.
- **Page settings**: `title`, `description` and `home`. Press Ctrl+Space between the two `---` at the top.
- **What a word or setting does** when you point at it.
- **From `from=button.tsx` to that file**, as with links.
- **What the build would refuse** gets a line under it: `live` on a language that cannot run, a line that is not there, a file that is missing.

![A guide with a line under live after sh, and the list after tsx: live, live=frame, live=only, mark and more](images/press.png)

### Short words

Type one in a JavaScript or TypeScript file and press Tab. The code is written out, with its imports. Tab again goes to the next name to fill in.

| Word | What it writes |
| --- | --- |
| `bsc`, `bsce` | a component, named after the file; the same as the default export |
| `bscp` | a component with props * |
| `bss`, `bsm`, `bse`, `bsr` | a signal, memo, effect, resource |
| `bsst` | a store, when the project has `@brishstack/store` |
| `bsmo`, `bscl` | `onMount`, `onCleanup` |
| `bsctx` | a context, with its provider and a function to read it * |
| `bsf`, `bssh`, `bssw` | `For`, `Show`, `Switch` with `Match` * |
| `bsrouter`, `bsrt` | a router with its first page, and one route, when the project has `@brishstack/router` |
| `bslink` | a link to a page, for the same projects * |
| `bsform`, `bssend` | a form *, and the function that reads it |

\* In files with JSX: `.jsx` and `.tsx`. In `.js` and `.ts` files a component has an `html` template.

![The list after bs, with bsc, bsce, bss and more](images/short.png)

Type `bs-` to search all of them by name, such as `bs-signal`, and every block that **Insert a Block** has: `bs-card`, `bs-dialog`, `bs-sign-in`. Those of `primitives` end in `-primitive`.

![The list after bs-ca, with calendar, card and carousel](images/words.png)

There are no keys set, as they could be taken already. To choose your own, open **Keyboard Shortcuts** in VS Code and look for `BrishStack`.

## Where it works

Classes and icons: in HTML, JavaScript, TypeScript, JSX, Vue, Svelte, Astro, PHP and Blade, in `class="…"`, `className={…}`, `bx(…)` and `variants(…)`.

Templates: in JavaScript and TypeScript. The colours are in every `html`, `svg` and `mathml` template, whichever package it is from. While a tag in a template is not closed yet, they may be wrong below it, and also after a `<script>` or `<style>` that is on one line with the end of its template.

Components and short words: in JavaScript and TypeScript.

Links: in JavaScript, TypeScript, JSX, Vue, Svelte and HTML. The routes are looked for in the same package as the link. Vue and Svelte need the extension of that framework. In Angular it goes to the field that names the page when the Angular extension is installed, and else to the route. Routes in an Angular template that is a file of its own are not found.

Guides: in Markdown.

## Settings

Each part can be switched off.

| Setting | At first | |
| --- | --- | --- |
| `brishstack.css.enable` | `auto` | `auto`: not in a project that also has Tailwind, as its extension suggests too. `on`: there too. `off`: never |
| `brishstack.css.colors` | on | the squares |
| `brishstack.css.mistakes` | on | the lines under misspelt classes |
| `brishstack.icons.enable` | on | the pictures |
| `brishstack.ui.enable` | on | the sentence and the link to the guide |
| `brishstack.words.enable` | on | the short words |
| `brishstack.router.enable` | on | from a link to its page |
| `brishstack.press.enable` | on | all help in guides |
| `brishstack.js.enable` | on | the list and the lines in templates. The colours stay |

## Private

It sends nothing anywhere, and never runs code of your project. It only reads files.

## More from BrishStack

[BrishStack Themes](https://marketplace.visualstudio.com/items?itemName=brishstack.brishstack-themes): three calm themes, each in dark and light.
