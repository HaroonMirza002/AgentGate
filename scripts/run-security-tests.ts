import { execSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

async function main() {
  let output = '';
  let status = 'PASS';
  try {
    output = execSync('npx vitest run --reporter=verbose', { encoding: 'utf-8' });
  } catch (err: any) {
    status = 'FAIL';
    output = err?.stdout ?? err?.message ?? String(err);
  }

  const md = `# AgentGate Security Test Results

- **Overall Status**: ${status}
- **Generated**: ${new Date().toISOString()}

## Test Output
\`\`\`
${output.trim()}
\`\`\`

## Residual Risks
- A model can still write a persuasive or misleading draft that a human approver might mistakenly approve.
- Prompt-injection defences reduce but do not eliminate injection risk in free-text fields.
`;

  await fs.mkdir(path.resolve(process.cwd(), 'docs'), { recursive: true });
  await fs.writeFile(path.resolve(process.cwd(), 'docs/security-test-results.md'), md, 'utf-8');
  console.log(`Wrote docs/security-test-results.md (status=${status})`);
  console.log(output.trim());
  console.log(`\nWrote docs/security-test-results.md (status=${status})`);
  if (status === 'FAIL') process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

