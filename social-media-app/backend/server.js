// Aura Hybrid Social-Chat-Wallet Entry Wrapper
// Registers TypeScript compilation on-the-fly for immediate execution

try {
  require('ts-node').register();
  require('./src/server.ts');
} catch (err) {
  console.error('Failed to boot TypeScript wrapper. Ensure ts-node is installed. Error:', err.message);
}
