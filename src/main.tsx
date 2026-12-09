import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/400-italic.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/400-italic.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource/courier-prime/700-italic.css';
import './app/app.css';
import { App } from './app/App';
import { boot } from './app/boot';

void boot().then((ctx) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App ctx={ctx} />
    </StrictMode>,
  );
});
