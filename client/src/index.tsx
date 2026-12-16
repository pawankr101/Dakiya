import { createRoot } from 'react-dom/client';
import './index.scss';
import { Guards } from '@dakiya/utils';
import { App } from './app';

function renderApp() {
    const RootElement = document.getElementById('root');
    if (Guards.isNull(RootElement)) {
        console.error("'Root' element not found");
    } else {
        const ROOT = createRoot(RootElement);
        ROOT.render(<App/>);
    }
}

renderApp();
