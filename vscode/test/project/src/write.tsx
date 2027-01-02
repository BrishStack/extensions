import { Editor, renderHtml } from '@brishstack/editor/react';

export const Write = () => <Editor />;
export const html = renderHtml({ version: 1, blocks: [] });
