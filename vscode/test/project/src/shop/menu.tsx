import { Link } from '@brishstack/router';
import { router } from './routes';

export const Menu = () => (
  <nav>
    <Link to={'/'}>Home</Link>
    <Link to="/teas/:id" params={{ id: 'assam' }}>A tea</Link>
    <Link to="/about">About</Link>
    <Link to="/none">None</Link>
    <button onClick={() => router.go('/reports')}>Reports</button>
  </nav>
);
