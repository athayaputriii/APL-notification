const app = require('./app');

const { connectDB } = require('./config/db');
const { connectRedis } = require('./config/redis');
const { initDB } = require('./config/init-db');
const { connectRabbitMQ, setOnConnected } = require('./config/rabbitmq');
const { startConsumer } = require('./services/trackerConsumer');

const PORT = process.env.PORT || 8080;

async function start() {
  try {
    await connectDB();
    await initDB();
    await connectRedis();

    // startConsumer dipanggil setiap kali RabbitMQ berhasil konek (termasuk reconnect)
    setOnConnected(async () => {
      await startConsumer();
    });

    // RabbitMQ non-blocking — service tetap jalan walau rabbit belum siap
    connectRabbitMQ();

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`\n🚀 Kelompok 5 — Freelance Hub Notify`);
      console.log(`   Port    : http://0.0.0.0:${PORT}`);
      console.log(`   Health  : http://0.0.0.0:${PORT}/health`);
      console.log(`   GUI     : http://0.0.0.0:${PORT}/`);
      console.log(`   Admin   : http://0.0.0.0:${PORT}/admin`);
    });
  } catch (err) {
    console.error('❌ Gagal start:', err.message);
    process.exit(1);
  }
}

start();
