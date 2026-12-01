export const config = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8092/v1',
  turnstileSiteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY || '',
  displayTimezone: 'Asia/Colombo',
}
