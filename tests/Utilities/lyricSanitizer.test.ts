import { expect, test } from 'vitest';
import { LYRIC_LIMITS, formatLyricCharacter, sanitizeLyrics, utf8ByteLength, validateLyricLimits, validateLyrics } from '@shared/parsers/lyrics/LyricSanitizer';

test('Keeps letters in any language, numbers and spaces', () => {
	const input = 'Ångström 42 naïve 日本語 12 Ελληνικά';
	const result = sanitizeLyrics(input);

	expect(result.text).toBe(input);
	expect(result.strippedCharacters).toBe(0);
	expect(result.changed).toBe(false);
});

test('Normalises tabs and non-breaking spaces to a single space', () => {
	const result = sanitizeLyrics('[00:07.75]Hello\tworld\u00a0again');

	expect(result.text).toBe('[00:07.75]Hello world again');
	expect(result.strippedCharacters).toBe(0);
	expect(result.normalizedCharacters).toBe(2);
	expect(result.changed).toBe(true);
});

test('Normalises CR and CRLF to LF without joining lines', () => {
	expect(sanitizeLyrics('[00:00.00]a\r\n[00:03.00]b').text).toBe('[00:00.00]a\n[00:03.00]b');
	expect(sanitizeLyrics('[00:00.00]a\r[00:03.00]b').text).toBe('[00:00.00]a\n[00:03.00]b');
});

test('Splits a joined repeated line timestamp into separate lines', () => {
	expect(sanitizeLyrics('[00:00.00]a[00:05.00]b').text).toBe('[00:00.00]a\n[00:05.00]b');
});

test('Strips characters that cannot appear in a song', () => {
	const result = sanitizeLyrics('[00:07.75]<b>Rock</b> | "loud" \\ % ` ;');

	// < > | \ % ` ; are gone; quotes are allowed now, so they stay.
	expect(result.text).toBe('[00:07.75]bRockb  "loud"');
	expect(result.strippedCharacters).toBeGreaterThan(0);
	expect(result.text).not.toMatch(/[<>|\\%`;]/);
});

test('Keeps quotes and asterisks', () => {
	const input = '[00:00.00]She said "hello" *2* and it\'s fine';
	const result = sanitizeLyrics(input);

	expect(result.text).toBe(input);
	expect(result.strippedCharacters).toBe(0);
	expect(result.changed).toBe(false);
});

test('Keeps the documented punctuation set', () => {
	const input = "[00:00.00]Oh! (yes) - it's @ #1 + more? & 2.5, x:y ~ tilde";
	const result = sanitizeLyrics(input);

	expect(result.text).toBe(input);
	expect(result.strippedCharacters).toBe(0);
});

test('Reports the first invalid character with its line and column', () => {
	const result = sanitizeLyrics('[00:00.00]Clean line\n[00:05.00]Bad <b>word</b>');

	expect(result.firstInvalid).toEqual({ char: '<', codePoint: 0x3c, line: 2, column: 15 });
	expect(result.strippedCharacters).toBe(5);
});

test('Reports the first invalid character on a single line', () => {
	const result = sanitizeLyrics('Hello <world>');

	expect(result.firstInvalid).toEqual({ char: '<', codePoint: 0x3c, line: 1, column: 7 });
});

test('Whitespace is normalised, never rejected', () => {
	const result = sanitizeLyrics('[00:00.00]a\tb');

	expect(result.text).toBe('[00:00.00]a b');
	expect(result.strippedCharacters).toBe(0);
	expect(result.normalizedCharacters).toBe(1);
	expect(result.firstInvalid).toBeNull();
	expect(validateLyrics('[00:00.00]a\tb').valid).toBe(true);
});

test('Script payloads are stripped and cannot survive', () => {
	const result = sanitizeLyrics('[00:01.00]<script>alert("pwned")</script>');

	expect(result.text).not.toMatch(/[<>'/]/);
	expect(result.text).toContain('script');
	expect(sanitizeLyrics(result.text).text).toBe(result.text);
});

test('Preserves LRC line times, word times and chord tokens', () => {
	const input = '[00:07.75]<00:10.51>{00:12.44,A#dim}{00:13.63,C/G} Hello';
	const result = sanitizeLyrics(input);

	expect(result.text).toBe(input);
	expect(result.strippedCharacters).toBe(0);
});

test('Keeps LRC metadata blocks', () => {
	const result = sanitizeLyrics('[ar:Some Artist]\n[ti:Song Title]\n[offset:+500]\n[00:00.00]First line');

	expect(result.text).toBe('[ar:Some Artist]\n[ti:Song Title]\n[offset:+500]\n[00:00.00]First line');
	expect(result.strippedCharacters).toBe(0);
});

test('Trims lines and removes empty lines', () => {
	const result = sanitizeLyrics('[00:00.00]First line\n   \n\t\n[00:05.00]Second line   ');

	expect(result.text).toBe('[00:00.00]First line\n[00:05.00]Second line');
	expect(result.changed).toBe(true);
});

test('Handles empty input', () => {
	expect(sanitizeLyrics('')).toEqual({
		text: '',
		strippedCharacters: 0,
		normalizedCharacters: 0,
		firstInvalid: null,
		changed: false
	});
	expect(sanitizeLyrics(null).text).toBe('');
	expect(sanitizeLyrics(undefined).text).toBe('');
	expect(sanitizeLyrics(' \t \n\r\n').text).toBe('');
});

test('CRLF line endings are not reported as a change', () => {
	const result = sanitizeLyrics('[00:00.00]One\r\n[00:05.00]Two');

	expect(result.text).toBe('[00:00.00]One\n[00:05.00]Two');
	expect(result.strippedCharacters).toBe(0);
	expect(result.changed).toBe(false);
});

test('Normalises carriage returns so \n is the only line break', () => {
	const result = sanitizeLyrics('[00:00.00]One\r\n[00:05.00]Two\r[00:09.00]Three');

	expect(result.text).toBe('[00:00.00]One\n[00:05.00]Two\n[00:09.00]Three');
	expect(result.text).not.toContain('\r');
	expect(result.strippedCharacters).toBe(0);
	expect(result.changed).toBe(false);
});

test('Is idempotent', () => {
	const dirty = '[00:01.00]<b>Hello</b>\tworld & "friends"\n\n[00:05.00]Bye!';
	const once = sanitizeLyrics(dirty);
	const twice = sanitizeLyrics(once.text);

	expect(twice.text).toBe(once.text);
	expect(twice.strippedCharacters).toBe(0);
	expect(twice.changed).toBe(false);
});

test('limits match the API', () => {
	// Mirrors MaxCharacters / MaxBytes / MaxLines / MaxLineLength in
	// bandguy-api-server/backend/SyncUpRocks.Types/LyricSanitizer.cs.
	expect(LYRIC_LIMITS).toEqual({ maxCharacters: 10_000, maxBytes: 15_000, maxLines: 200, maxLineLength: 500 });
});

test('rejects content over the character limit with the API wording', () => {
	// 19 lines of 499 + one of 500 = exactly the budget, and every line is inside the
	// per-line limit, so only the total can trip.
	const atLimit = [...Array.from({ length: 19 }, () => 'a'.repeat(499)), 'a'.repeat(500)].join('\n');

	expect(atLimit.length).toBe(LYRIC_LIMITS.maxCharacters);
	expect(validateLyricLimits(atLimit)).toBeNull();
	expect(validateLyricLimits(atLimit + 'a')).toBe('Lyric content is too long (max 10,000 characters).');
});

test('rejects content over the UTF-8 byte limit even under the character limit', () => {
	// 6,000 CJK characters: under the character limit, 18,000 bytes on the wire, which is
	// what the upload endpoint measures. This used to pass the editor and 413 at the API.
	const content = '日'.repeat(6_000);

	expect(content.length).toBeLessThan(LYRIC_LIMITS.maxCharacters);
	expect(utf8ByteLength(content)).toBeGreaterThan(LYRIC_LIMITS.maxBytes);
	expect(validateLyricLimits(content)).toBe('Lyric content is too large (max 15,000 bytes).');
});

test('rejects too many lines and overlong lines', () => {
	const lines = Array.from({ length: LYRIC_LIMITS.maxLines }, (_, index) => `[00:00.00]line ${index}`);

	expect(validateLyricLimits(lines.join('\n'))).toBeNull();
	expect(validateLyricLimits([...lines, '[00:00.00]one too many'].join('\n'))).toBe(
		'Lyric content has too many lines (max 200).'
	);

	// the timestamp counts towards the 500: 10 characters of it + 490 letters
	const longLine = `[00:00.00]${'a'.repeat(LYRIC_LIMITS.maxLineLength - 10)}`;
	expect(validateLyricLimits(longLine)).toBeNull();
	expect(validateLyricLimits(`${longLine}a`)).toBe('A lyric line is too long (max 500 characters).');
});

test('limits are measured on the sanitized text, not the raw input', () => {
	// 250 lines, 63 of them blank: the sanitizer drops them, so the stored text is 187
	// lines and has to pass. Counting raw lines rejected content the API would accept.
	const raw = Array.from({ length: 250 }, (_, index) => (index % 4 === 0 ? '   ' : '[00:00.00]line')).join('\n');

	expect(raw.split('\n').length).toBeGreaterThan(LYRIC_LIMITS.maxLines);
	expect(sanitizeLyrics(raw).text.split('\n').length).toBe(187);
	expect(validateLyricLimits(sanitizeLyrics(raw).text)).toBeNull();
	expect(validateLyrics(raw).limitError).toBeNull();
	expect(validateLyrics(raw).valid).toBe(true);
});

test('validateLyrics reports limit problems alongside the grammar', () => {
	const tooMany = validateLyrics(Array.from({ length: 250 }, (_, index) => `[00:00.00]line ${index}`).join('\n'));

	expect(tooMany.limitError).toBe('Lyric content has too many lines (max 200).');
	expect(tooMany.error).toBeNull();
	expect(tooMany.valid).toBe(false);

	expect(validateLyrics('').limitError).toBe('Lyric content cannot be empty.');
});

test('a byte order mark is dropped as an invisible character', () => {
	// No BOM handling by design: files are assumed to be UTF-8, so U+FEFF is just an
	// invisible character. It is removed like any other zero-width character instead of
	// being reported as unsupported - the same rule as the API.
	const result = sanitizeLyrics('\uFEFF[00:00.00]Hello');

	expect(result.text).toBe('[00:00.00]Hello');
	expect(result.strippedCharacters).toBe(0);
	expect(result.normalizedCharacters).toBe(1);
	expect(result.firstInvalid).toBeNull();
	expect(validateLyrics('\uFEFF[00:00.00]Hello').valid).toBe(true);
});

test('invisible characters are escaped for the user message', () => {
	// Printing the raw character would give an empty-looking quote in the toast.
	expect(formatLyricCharacter('\uFEFF')).toBe('\\uFEFF');
	expect(formatLyricCharacter('\u200B')).toBe('\\u200B');
	expect(formatLyricCharacter('\u0000')).toBe('\\u0000');
	expect(formatLyricCharacter('<')).toBe('<');
	expect(formatLyricCharacter('é')).toBe('é');
});

test('accepts text pasted from a web page', () => {
	// Regression: a line pasted from a lyrics site used to be rejected because the apostrophe
	// is U+2019, and a non-breaking space was counted as a stripped character (reported as an
	// error with no offending character at all). Text is synthetic, not a real lyric.
	const pasted = '[00:12.20]It\u2019s a test line';
	const result = sanitizeLyrics(pasted);

	expect(result.text).toBe("[00:12.20]It's a test line");
	expect(result.strippedCharacters).toBe(0);
	expect(result.normalizedCharacters).toBe(1);
	expect(result.firstInvalid).toBeNull();
	expect(validateLyrics(pasted).valid).toBe(true);

	const spaced = sanitizeLyrics("[00:12.20]It's\u00a0a\u00a0test\u00a0line");

	expect(spaced.text).toBe("[00:12.20]It's a test line");
	expect(spaced.strippedCharacters).toBe(0);
	expect(spaced.normalizedCharacters).toBe(3);
	expect(validateLyrics("[00:12.20]It's\u00a0a\u00a0test\u00a0line").valid).toBe(true);
});

test('maps typographic quotes, dashes and ellipses to ASCII', () => {
	const result = sanitizeLyrics('[00:12.20]He said \u201chi\u201d \u2013 oh\u2026 (it\u2019s \u2018fine\u2019)');

	expect(result.text).toBe('[00:12.20]He said "hi" - oh... (it\'s \'fine\')');
	expect(result.strippedCharacters).toBe(0);
	expect(result.normalizedCharacters).toBe(7);
});

test('drops invisible formatting characters without rejecting the lyric', () => {
	// Soft hyphen, zero-width space, zero-width joiner, word joiner and the byte order
	// mark carry no lyric content - they are removed, not reported as unsupported.
	const result = sanitizeLyrics('[00:12.20]te\u00adst\u200b \u200d\u2060 \ufeffline');

	expect(result.text).toBe('[00:12.20]test  line');
	expect(result.strippedCharacters).toBe(0);
	expect(result.normalizedCharacters).toBe(5);
	expect(result.firstInvalid).toBeNull();
});

test('unicode line separators become line breaks instead of being swallowed', () => {
	const result = sanitizeLyrics('[00:01.00]One\u2028[00:05.00]Two\u2029[00:09.00]Three');

	expect(result.text).toBe('[00:01.00]One\n[00:05.00]Two\n[00:09.00]Three');
	expect(result.strippedCharacters).toBe(0);
	expect(result.normalizedCharacters).toBe(2);
});

test('normalisation is still stable on a second pass', () => {
	const once = sanitizeLyrics('[00:12.20]It\u2019s \u2013 fine\u2026');

	expect(sanitizeLyrics(once.text)).toEqual({
		text: once.text,
		strippedCharacters: 0,
		normalizedCharacters: 0,
		firstInvalid: null,
		changed: false
	});
});
test('keeps metadata lines verbatim, including a URL value', () => {
	// Library-shaped file: [re:www.megalobiz.com/lrc/maker] is legitimate LRC metadata, and
	// the slashes in it used to get the whole file rejected on save. Text is synthetic.
	const input = [
		'[ar:Some Artist]',
		'[re:www.megalobiz.com/lrc/maker]',
		'[ve:v1.2.3]',
		'[length:04:53.40]',
		'[00:19.98]A made up line for the test'
	].join('\n');

	const result = sanitizeLyrics(input);

	expect(result.text).toBe(input);
	expect(result.strippedCharacters).toBe(0);
	expect(validateLyrics(input).valid).toBe(true);
});

test('a metadata value cannot smuggle markup', () => {
	// '<' and '>' are not accepted in a metadata value either, so the line is sanitised like
	// lyric text - the tag survives, the payload does not.
	const result = sanitizeLyrics('[ti:<script>alert(1)</script>]\n[00:19.98]Hello');

	expect(result.text).not.toMatch(/[<>]/);
	expect(result.text).toContain('alert(1)');
});

test('a slash in lyric text is still rejected', () => {
	// Only metadata values may carry URLs - the sung text keeps the strict character set.
	const result = sanitizeLyrics('[00:19.98]and/or');

	expect(result.strippedCharacters).toBe(1);
	expect(result.firstInvalid).toEqual({ char: '/', codePoint: 0x2f, line: 1, column: 14 });
});
