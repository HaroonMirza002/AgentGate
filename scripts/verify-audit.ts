import path from 'node:path';
import { verifyAuditChain } from '@agentgate/agent-core';
import { JsonAuditStore } from '../apps/contacts-agent/src/storage/json-store.js';

async function main() {
  const dataDir = process.env.DATA_DIR ?? path.resolve(process.cwd(), 'data');
  const store = new JsonAuditStore(path.join(dataDir, 'audit.json'));
  const entries = await store.list();
  const result = verifyAuditChain(entries);

  if (result.valid) {
    console.log(`Audit chain VALID (${entries.length} entries verified).`);
    process.exit(0);
  } else {
    console.error(`Audit chain INVALID at index ${result.brokenAtIndex}: ${result.reason}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

