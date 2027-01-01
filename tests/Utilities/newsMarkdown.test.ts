import { describe, expect, it } from 'vitest';
import { MAX_MARKDOWN_LENGTH, markdownExcerpt, renderMarkdown, safeUrl } from '../../packages/shared/src/display/newsMarkdown';

describe('renderMarkdown', () => {
	it('escapes HTML in the source', () => {
		const html = renderMarkdown('<script>alert(1)</script> and <b>bold</b>');
		expect(html).not.toContain('<script>');
		expect(html).not.toContain('<b>');
		expect(html).toContain('&lt;script&gt;');
	});

	it('renders paragraphs, headings and lists', () => {
		const html = renderMarkdown('# Title\n\nFirst line\nsecond line\n\n- one\n- two\n\n1. step');
		expect(html).toContain('<h2>Title</h2>');
		expect(html).toContain('<p>First line second line</p>');
		expect(html).toContain('<ul><li>one</li><li>two</li></ul>');
		expect(html).toContain('<ol><li>step</li></ol>');
	});

	it('renders images and links but drops unsafe urls', () => {
		const html = renderMarkdown('![alt text](/news/a.png)\n\n[site](https://example.com)');
		expect(html).toContain('<img src="/news/a.png" alt="alt text"');
		expect(html).toContain('<a href="https://example.com" target="_blank" rel="noopener noreferrer">site</a>');
	});

	it('does not turn javascript: urls into links', () => {
		const html = renderMarkdown('[click](javascript:alert(1))');
		expect(html).not.toContain('javascript:');
		expect(html).toContain('<p>click</p>');
	});

	it('does not allow html inside link labels to break out', () => {
		const html = renderMarkdown('[*em* <b>x</b>](https://example.com)');
		expect(html).not.toContain('<b>');
		expect(html).toContain('&lt;b&gt;');
	});
});

describe('safeUrl', () => {
	it('accepts http, https and site-relative paths', () => {
		expect(safeUrl('https://example.com')).toBe('https://example.com');
		expect(safeUrl('http://example.com')).toBe('http://example.com');
		expect(safeUrl('/pricing')).toBe('/pricing');
	});

	it('rejects protocol-relative and script urls', () => {
		expect(safeUrl('//evil.example.com')).toBeNull();
		expect(safeUrl('javascript:alert(1)')).toBeNull();
		expect(safeUrl('data:text/html,<script>')).toBeNull();
	});
});

describe('markdownExcerpt', () => {
	it('drops markup and clamps length', () => {
		expect(markdownExcerpt('# Heading\n\nSome **bold** text with a [link](https://example.com).')).toBe(
			'Heading Some bold text with a link.'
		);

		const long = markdownExcerpt('word '.repeat(80));
		expect(long.endsWith('...')).toBe(true);
		expect(long.length).toBeLessThanOrEqual(180);
	});

	it('removes images but keeps link labels', () => {
		expect(markdownExcerpt('![shot](/news/a.png)\n\nRead [more](/pricing)')).toBe('Read more');
	});
});

describe('renderMarkdown hardening', () => {
	it('never emits an attribute break out of a link target', () => {
		const html = renderMarkdown('[x](/a" onmouseover="alert(1))');
		expect(html).not.toContain('onmouseover="');
		expect(html).not.toContain('<a ');
	});

	it('escapes HTML inside an image alt', () => {
		const html = renderMarkdown('![a"onerror="alert(1)](/a.png)');
		expect(html).not.toContain('onerror="');
		expect(html).toContain('<img src="/a.png" alt="a&quot;onerror=&quot;alert(1)"');
	});

	it('leaves already-escaped markup inert', () => {
		expect(renderMarkdown('&lt;script&gt;alert(1)&lt;/script&gt;')).not.toContain('<script>');
	});

	it('drops a link whose target turns into another host', () => {
		expect(safeUrl('/\\evil.example.com')).toBeNull();
		expect(safeUrl('/\\/\\evil.example.com')).toBeNull();
		expect(renderMarkdown('[x](/\\evil.example.com)')).not.toContain('<a ');
	});

	it('rejects control characters in a target', () => {
		expect(safeUrl('/pricing\u0000')).toBeNull();
		expect(safeUrl('https://example.com/\u0001x')).toBeNull();
	});

	it('cuts very long bodies instead of parsing them', () => {
		const started = performance.now();
		const html = renderMarkdown('['.repeat(MAX_MARKDOWN_LENGTH * 4));
		expect(performance.now() - started).toBeLessThan(1000);
		expect(html.length).toBeLessThan(MAX_MARKDOWN_LENGTH * 2);
	});
});
