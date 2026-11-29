
export const ENV_CONFIG = {
  API_BASE_URL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3500/api/v1',
  AI_BASE_URL: import.meta.env.VITE_AI_BASE_URL || '/ai-api/api/v1',
  API_TIMEOUT: Number(import.meta.env.VITE_API_TIMEOUT) || 15000,
  IS_DEV: import.meta.env.DEV,
  IS_PROD: import.meta.env.PROD,
} as const;

export default ENV_CONFIG;
