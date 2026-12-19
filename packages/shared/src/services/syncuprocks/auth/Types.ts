/**
 * Role required to use the Mixing Room app (song library, setlists, tracks).
 * Users without it are redirected to the Jam app, where they can join a jam.
 */
export const MIXING_STATION_ROLE = "mixing-station";

export interface LoggedInStatus {
    isLoggedIn: boolean;
    userId: string;
    userProfileName: string;
    username: string;
    logInUrl?: string;
    logOutUrl?: string;
    roles?: string[];
}
