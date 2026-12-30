import { html } from '@brishstack/web/html';

const busy = () => false;
const size = 'p-4';
const label = 'Save';

export const view = html`
  <button disabled=${busy} class="btn ${size}" onClick=${() => 1}>${label}</button>
`;
export const wrong = html`<p ${size}></p>`;
export const long = html`<ul>${[1].map((row) => {
  row;
})}</ul>`;
const after = 1;
export default after;
