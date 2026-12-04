import { createRoot } from 'react-dom/client';
import App from './App';
import { isPopupLanding } from './auth';
import './index.css';
const root = document.getElementById('root')!;
if (isPopupLanding()) import('./signinLanding').then(m => m.runSignInLanding(root));
else createRoot(root).render(<App />);
