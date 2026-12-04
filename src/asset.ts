/** Prefix a public-folder path with the Vite base ('/' locally, '/wynncodex/' on GitHub Pages). */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
