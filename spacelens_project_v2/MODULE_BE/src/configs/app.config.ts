import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  port: Number(process.env.PORT) || 3500,
  nodeEnv: process.env.NODE_ENV || 'development',
  prefixApi: process.env.PREFIX_API || 'api/v1',
  swaggerPath: process.env.SWAGGER_PATH || 'docs',
  aiBaseUrl: (process.env.AI_BASE_URL || 'http://127.0.0.1:8500').replace(/\/+$/, ''),
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 15000,
}));
