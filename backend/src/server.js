const app = require('./app');
const { provisionAdmin } = require('./services/authService');

async function start() {
  await provisionAdmin();
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '127.0.0.1';
  app.listen(port, host, () => console.log(`EduSupport API listening on http://${host}:${port}`));
}

start().catch(error => {
  console.error(`Startup failed: ${error.message}`);
  process.exitCode = 1;
});
