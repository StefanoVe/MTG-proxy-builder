import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { loadCatalog } from './reconstruction/catalog.js';
import { I18nProvider } from './i18n.js';
import { UpdateNotice } from './UpdateNotice.js';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
const start = () => root.render(<I18nProvider><App /><UpdateNotice /></I18nProvider>);
loadCatalog().then(start, start);
if (navigator.userAgent.includes('Macintosh')) document.documentElement.classList.add('mac');
