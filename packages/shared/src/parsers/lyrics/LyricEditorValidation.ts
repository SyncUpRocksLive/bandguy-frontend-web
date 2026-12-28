import {
	formatCodePoint,
	formatLyricCharacter,
	validateLyrics,
	type LyricValidationResult
} from './LyricSanitizer';

export interface LyricEditorValidation {
	valid: boolean;
	error: string;
	sanitizedText: string;
	details: LyricValidationResult;
}

const UNSUPPORTED_MESSAGE =
	"Only letters, numbers, spaces and LRC punctuation ([ ] { } , : . ! ? @ # ( ) - + & ' ~ \" *) are allowed.";

/** The editor and the upload path share this check, so a saved file is a file the parser accepts. */
export function validateLyricEditorText(input: string): LyricEditorValidation {
	const data = input.trim();
	if (data === '') {
		return { valid: false, error: 'Content cannot be empty', sanitizedText: '', details: validateLyrics('') };
	}

	const details = validateLyrics(data);
	const sanitized = details.sanitized;

	if (sanitized.strippedCharacters > 0) {
		const invalid = sanitized.firstInvalid;
		if (invalid) {
			const charLabel = formatLyricCharacter(invalid.char);
			return {
				valid: false,
				error: `Unsupported character '${charLabel}' (${formatCodePoint(invalid.codePoint)}) at line ${invalid.line}, column ${invalid.column}. ${UNSUPPORTED_MESSAGE}`,
				sanitizedText: sanitized.text,
				details
			};
		}

		return {
			valid: false,
			error: `Lyrics contain ${sanitized.strippedCharacters} unsupported character(s). ${UNSUPPORTED_MESSAGE}`,
			sanitizedText: sanitized.text,
			details
		};
	}

	if (details.limitError) {
		return { valid: false, error: details.limitError, sanitizedText: sanitized.text, details };
	}

	if (details.error) {
		return {
			valid: false,
			error: `${details.error.message} (line ${details.error.line}, column ${details.error.column})`,
			sanitizedText: sanitized.text,
			details
		};
	}

	return { valid: true, error: 'Valid', sanitizedText: sanitized.text, details };
}
