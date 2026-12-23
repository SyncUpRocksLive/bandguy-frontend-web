import { MIXING_STATION_ROLE } from './Types';

const BASE_ROLE_LABEL = 'User';

/** Keycloak realm roles that map to something meaningful for a musician. */
const ROLE_LABELS: Record<string, string> = {
	[MIXING_STATION_ROLE]: 'Mixing Room',
};

/** Identity-provider bookkeeping roles that are noise in the account popup. */
const INTERNAL_ROLE_PREFIXES = ['default-roles-', 'offline', 'uma_'];

function toLabel(role: string): string {
	const label = ROLE_LABELS[role];
	if (label) return label;

	return role
		.split(/[-_]+/)
		.filter(Boolean)
		.map((word) => word[0].toUpperCase() + word.slice(1))
		.join(' ');
}

/** Friendly role names for display; every signed-in account is at least a User. */
export function friendlyRoles(roles: string[]): string[] {
	const labels = [BASE_ROLE_LABEL];

	for (const role of roles) {
		if (INTERNAL_ROLE_PREFIXES.some((prefix) => role.startsWith(prefix))) continue;

		const label = toLabel(role);
		if (!labels.includes(label)) labels.push(label);
	}

	return labels;
}
