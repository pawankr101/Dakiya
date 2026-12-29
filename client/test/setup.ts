import { registerHooks } from 'node:module';
import { afterEach } from 'node:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { cleanup } from '@testing-library/react';

GlobalRegistrator.register();

afterEach(() => {
	cleanup();
});

registerHooks({
	load(url, context, nextLoad) {
		if (url.endsWith('.module.scss') || url.endsWith('.module.css')) {
			return {
				format: 'module',
				shortCircuit: true,
				source: 'export default new Proxy({}, { get: (_, prop) => String(prop) });'
			};
		}
		if (url.endsWith('.scss') || url.endsWith('.css')) {
			return {
				format: 'module',
				shortCircuit: true,
				source: 'export default "";'
			};
		}
		return nextLoad(url, context);
	}
});
