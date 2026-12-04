// Wynncraft OAuth2 app settings. Fill in WYNN_CLIENT_ID once the app is registered at
// https://wynncraft.com/account/dashboard?section=applications (the secret lives only in the wynn-relay Worker).
const CLIENT_ID = 'BaZZHv9tQJRtCC0d695F-JAiyiyQkYsv'; // <- paste the Wynncraft OAuth Application ID here
export const WYNN_CLIENT_ID: string = CLIENT_ID || (import.meta.env.VITE_WYNN_CLIENT_ID as string | undefined) || '';
export const RELAY = 'https://wynn-relay.jaluku-pinch.workers.dev';
export const AUTHORIZE_URL = 'https://wynncraft.com/authorize';
// Everything a user's own journal can show. map/locations/player has no documented scope (it uses the signed-in
// account's linked players); online_status covers the "online / which world" part.
export const WYNN_SCOPES = ['identify', 'main_access', 'character_list_access', 'character_data_access', 'character_build_access', 'online_status'];
