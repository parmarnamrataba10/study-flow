import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';

const PORT = Number(process.env.PORT) || 5000;
let server;

async function start() {
  try {
    await connectDB();

    server = app.listen(PORT, () => {
      console.log(`StudyFlow is running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Could not start StudyFlow:');
    console.error(error.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`\n${signal} received. Shutting down StudyFlow...`);

  if (server) {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (error) => {
  console.error('Unhandled promise rejection:', error);
});

start();
