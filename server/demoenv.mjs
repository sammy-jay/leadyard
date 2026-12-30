/** For server/demo.ts: an empty database in memory, and nothing that could leave the computer. */
/** @type {NodeJS.ProcessEnv} */
export const demoEnv = {
  ...process.env,
  MONGODB_URI: 'off',
  LEADYARD_SAMPLE: 'on',
  AI: 'off',
  SMTP_URL: '',
  SMTP_HOST: '',
  APP_SECRET: 'demo',
  NODE_ENV: 'test',
};
