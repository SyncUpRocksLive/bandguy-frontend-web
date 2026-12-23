import { expect, test } from 'vitest';
import { friendlyRoles } from '@shared/services/syncuprocks/auth/Roles';

test('every account is at least a User', () => {
	expect(friendlyRoles([])).toEqual(['User']);
	expect(friendlyRoles(['default-roles-bandguy'])).toEqual(['User']);
});

test('realm roles are mapped to friendly names', () => {
	expect(friendlyRoles(['default-roles-bandguy', 'mixing-station'])).toEqual(['User', 'Mixing Room']);
});

test('identity provider bookkeeping roles are hidden', () => {
	expect(friendlyRoles(['offline_access', 'uma_authorization', 'default-roles-bandguy'])).toEqual(['User']);
});

test('unknown roles are title cased instead of dropped', () => {
	expect(friendlyRoles(['jam_host', 'band-manager'])).toEqual(['User', 'Jam Host', 'Band Manager']);
});

test('duplicate labels appear once', () => {
	expect(friendlyRoles(['mixing-station', 'mixing-station'])).toEqual(['User', 'Mixing Room']);
});
