import { createApp } from './app.js';

export { createApp };

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('server/index.js') || process.argv[1].endsWith('index.js'));

if (isDirectRun) {
  const envPort = Number(process.env.PORT);
  const PORT =
    Number.isFinite(envPort) &&
    envPort > 0 &&
    !(process.env.NODE_ENV !== 'production' && envPort === 8080)
      ? envPort
      : 3000;
  const app = createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Royal Ultrasound & Hospital server listening on http://0.0.0.0:${PORT}`);
  });
}
