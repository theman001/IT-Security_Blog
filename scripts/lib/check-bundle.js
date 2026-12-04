// Forbidden strings in the built client bundle: DB credentials/driver must stay server-side, and the
// contact address must stay runtime-assembled (src/lib/mail.js) so harvesters scanning the JS miss it.
export const FORBIDDEN = ['postgresql://', 'postgres://', 'DATABASE_URL', 'neon.tech', '@neondatabase', 'neondb_owner', 'app_reader', '@gmail.com'];

/** Names of the forbidden patterns found in `text` (never the matched text itself). */
export const scanText = (text) => FORBIDDEN.filter((p) => text.includes(p));
