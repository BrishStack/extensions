import { createRouter, route } from '@brishstack/router';
import { Home, Shop, Tea } from './pages';

export const router = createRouter({
  routes: [
    route('/', { view: Shop, children: [route('/', { view: Home }), route('/teas/:id', { view: Tea })] }),
    route('/reports', { lazy: () => import('./reports') }),
    // Old: route('/about', { view: Home }),
    route('/about', { view: () => 'About us' }),
  ],
});
