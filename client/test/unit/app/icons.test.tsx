import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { render } from '@testing-library/react';
import { GoogleIcon, MicrosoftIcon } from '../../../src/app/icons';

describe('App Icons', () => {
	it('renders GoogleIcon and forwards SVG props', () => {
		const { container } = render(<GoogleIcon width={24} height={24} aria-label="Google" />);
		const svg = container.querySelector('svg');
		assert.ok(svg);
		assert.equal(svg.getAttribute('width'), '24');
		assert.equal(svg.getAttribute('aria-label'), 'Google');
	});

	it('renders MicrosoftIcon', () => {
		const { container } = render(<MicrosoftIcon width={20} height={20} />);
		assert.ok(container.querySelector('svg'));
	});
});
