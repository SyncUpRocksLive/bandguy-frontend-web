/**
 * Minimal, deliberately boring markdown for news items: headings, paragraphs, lists, bold/italic, inline code,
 * links and images. Everything is HTML-escaped first, so author content can never inject markup - the output is
 * built from escaped text and a fixed set of tags.
 *
 * Trust boundary: news is operator-authored and never user content. The escaping below is there so a sloppy link,
 * a pasted `<div>` or a huge document cannot break the page, not as a defence against hostile input. If user
 * content is ever rendered here, validation belongs on the publish path and this should be replaced by a real
 * sanitizer.
 *
 * Not a spec-compliant markdown parser. News is short prose with a few sections and image links; if that stops
 * being true, swap in a real parser and keep the escaping step.
 */

const ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};

export function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/**
 * Only http(s) and site-relative links survive; anything else (javascript:, data:) is dropped. Backslashes are
 * rejected because browsers treat them as slashes for special schemes, so `/<backslash>host` would leave the site.
 */
export function safeUrl(raw: string): string | null {
	const url = raw.trim();
	if (!url || url.includes('\\') || /[\u0000-\u001f]/.test(url)) return null;
	if (/^https?:\/\//i.test(url)) return url;
	if (/^\/(?!\/)/.test(url)) return url;
	return null;
}

/**
 * Long inputs are cut, not parsed. Link and bracket scanning is quadratic in the length of an unmatched run
 * (`[[[[...`), so an unbounded body would freeze the tab; news is prose, not a document.
 */
export const MAX_MARKDOWN_LENGTH = 20_000;

export function renderMarkdown(markdown: string): string {
	const source = markdown.length > MAX_MARKDOWN_LENGTH ? markdown.slice(0, MAX_MARKDOWN_LENGTH) : markdown;
	const lines = source.replace(/\r\n?/g, '\n').split('\n');
	const out: string[] = [];
	let paragraph: string[] = [];
	let listItems: string[] = [];
	let listOrdered = false;

	const flushParagraph = () => {
		if (paragraph.length === 0) return;
		out.push(`<p>${inline(paragraph.join(' '))}</p>`);
		paragraph = [];
	};

	const flushList = () => {
		if (listItems.length === 0) return;
		const tag = listOrdered ? 'ol' : 'ul';
		out.push(`<${tag}>${listItems.map((item) => `<li>${inline(item)}</li>`).join('')}</${tag}>`);
		listItems = [];
	};

	const flushAll = () => {
		flushParagraph();
		flushList();
	};

	for (const rawLine of lines) {
		const line = rawLine.trimEnd();

		if (line.trim() === '') {
			flushAll();
			continue;
		}

		const heading = /^(#{1,4})\s+(.*)$/.exec(line);
		if (heading) {
			flushAll();
			const level = heading[1].length + 1; // page owns h1, so ## maps to h3
			out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
			continue;
		}

		const bullet = /^[-*]\s+(.*)$/.exec(line);
		if (bullet) {
			flushParagraph();
			if (listItems.length > 0 && listOrdered) flushList();
			listOrdered = false;
			listItems.push(bullet[1]);
			continue;
		}

		const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
		if (numbered) {
			flushParagraph();
			if (listItems.length > 0 && !listOrdered) flushList();
			listOrdered = true;
			listItems.push(numbered[1]);
			continue;
		}

		flushList();
		paragraph.push(line.trim());
	}

	flushAll();
	return out.join('');
}

/**
 * Markdown reduced to readable prose, for the collapsed card in a list. Images go, link labels stay.
 */
export function markdownExcerpt(markdown: string, maxLength = 180): string {
	const text = markdown
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/^#{1,6}\s+/gm, '')
		.replace(/^\s*[-*]\s+/gm, '')
		.replace(/`|[*_>]/g, '')
		.replace(/\s+/g, ' ')
		.trim();

	if (text.length <= maxLength) return text;
	return `${text.slice(0, maxLength - 3).trimEnd()}...`;
}

function inline(text: string): string {
	let html = escapeHtml(text);

	// One level of nested parens is allowed in the target, so URLs like .../Foo_(bar) survive.
	const target = '((?:[^()\\s]|\\([^()\\s]*\\))+)';

	// Images before links: ![alt](src) would otherwise match the link rule.
	html = html.replace(new RegExp(`!\\[([^\\]]*)\\]\\(${target}\\)`, 'g'), (_, alt: string, src: string) => {
		const url = safeUrl(src);
		return url ? `<img src="${url}" alt="${alt}" loading="lazy" />` : '';
	});

	html = html.replace(new RegExp(`\\[([^\\]]+)\\]\\(${target}\\)`, 'g'), (_, label: string, href: string) => {
		const url = safeUrl(href);
		if (!url) return label;
		const external = /^https?:\/\//i.test(url);
		const rel = external ? ' target="_blank" rel="noopener noreferrer"' : '';
		return `<a href="${url}"${rel}>${label}</a>`;
	});

	html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
	html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
	html = html.replace(/(^|[\s(])\*([^*]+)\*/g, '$1<em>$2</em>');
	html = html.replace(/(^|[\s(])_([^_]+)_/g, '$1<em>$2</em>');

	return html;
}
