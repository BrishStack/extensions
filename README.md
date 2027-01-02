<img src="https://raw.githubusercontent.com/BrishStack/extensions/main/logo/brishstack.svg" alt="" width="72" height="72">

# BrishStack for code editors

BrishStack inside your code editor: suggestions, previews, checks and quick fixes for the BrishStack libraries that your project uses.

One extension covers them all. It looks at what your project has and turns on only those parts, so a new library needs no new extension.

| Editor | Folder | |
| --- | --- | --- |
| VS Code, and editors built on it | [vscode](vscode) | works, an early preview |
| Others, such as Zed and the JetBrains editors | | later |

What it does for each library is in [its guide](vscode/README.md#what-it-does).

## How it is made

- [`core`](core) has all that is not about one editor: text in, answers out. A new editor gets a small folder of its own on the same core.
- What a library means is not written here again. It is read from the library, so the editor and the build never differ.
- Nothing is loaded before a project needs it. The build stops when a file gets bigger than its limit in [`vscode/build.mjs`](vscode/build.mjs).
- It reads files as text, never runs code of a project, and sends nothing anywhere.

## Work on it

The packages `css`, `icons` and `js` are read from the folders beside this one, such as `../css`. Build those first. GitHub checks only the parts that need none of them. The guides of components and the blocks are read from `../ui`, `../primitives`, `../editor` and `../docs`, which need no build.
It needs the newest long-term version of Node.js, which is 26.

```sh
npm install
npm run check && npm run typecheck && npm test
npm run test:vscode   # in a real VS Code, which it downloads
```

`VSCODE=/path/to/the/program npm run test:vscode` uses a VS Code that you have. Your own settings are not touched.
To try it by hand, build it and run `code --extensionDevelopmentPath=$PWD/vscode ../my-project`.

The colour themes are in a repository of their own: [themes](https://github.com/BrishStack/themes).

## Licence

[MIT](LICENSE)
