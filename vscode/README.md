# BrishStack

BrishStack inside your editor: suggestions, previews, checks and quick fixes for the [BrishStack](https://brishstack.com) libraries that your project uses.

One extension for all of them. It looks at your `package.json` and turns on only the parts for what it finds. In any other project it does nothing.

![The list of suggestions after hover:bg-, with a square in each colour, the project's own first](images/suggestions.png)

## What it does

| Library | Help | |
| --- | --- | --- |
| `css` | Class suggestions, the CSS of a class, colours, misspelt classes, sorting | works now |
| `icons` | Pictures of icons | works now |
| `js` | Colours, suggestions and mistakes inside `html` templates | planned |
| `ui`, `primitives` | Guides when you point at a component, and ready blocks to insert | planned |
| `router`, `press` | From a link to its page, and help with page settings | planned |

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

## Where it works

HTML, JavaScript, TypeScript, JSX, Vue, Svelte, Astro, PHP and Blade: in `class="…"`, `className={…}`, `bx(…)` and `variants(…)`.

## Settings

Each part can be switched off.

| Setting | At first | |
| --- | --- | --- |
| `brishstack.css.enable` | `auto` | `auto`: not in a project that also has Tailwind, as its extension suggests too. `on`: there too. `off`: never |
| `brishstack.css.colors` | on | the squares |
| `brishstack.css.mistakes` | on | the lines under misspelt classes |
| `brishstack.icons.enable` | on | the pictures |

## Private

It sends nothing anywhere, and never runs code of your project. It only reads files.

## More from BrishStack

[BrishStack Theme](https://marketplace.visualstudio.com/items?itemName=brishstack.brishstack-theme): three calm themes, each in dark and light.
