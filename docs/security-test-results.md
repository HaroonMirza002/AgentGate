# AgentGate Security Test Results

- **Overall Status**: PASS
- **Generated**: 2026-12-16T10:07:45.437Z

## Test Output
```
[1m[7m[36m RUN [39m[27m[22m [36mv2.1.9 [39m[90mD:/AgentGate[39m

 [32m✓[39m packages/agent-core/tests/agent-core.test.ts[2m > [22magent-core[2m > [22mfilters fields by role and drops unknown fields
 [32m✓[39m packages/agent-core/tests/agent-core.test.ts[2m > [22magent-core[2m > [22mvalidates model output and drops unexpected keys
 [32m✓[39m packages/agent-core/tests/agent-core.test.ts[2m > [22magent-core[2m > [22mdetects audit chain tampering
 [32m✓[39m packages/agent-core/tests/agent-core.test.ts[2m > [22magent-core[2m > [22mcalculates cost and computes deterministic payload hash
 [32m✓[39m packages/agent-core/tests/agent-core.test.ts[2m > [22magent-core[2m > [22mregisters and validates tool inputs
[90mstdout[2m | apps/contacts-agent/tests/security.test.ts[2m > [22m[2mAgentGate Security & Failure Suite[2m > [22m[2mblocks restricted fields from sales_rep and viewer
[22m[39mSeeded 4 users and 200 SYNTHETIC contacts into C:\Users\ADMINI~1\AppData\Local\Temp\agentgate-test-6NZ3AR

 [32m✓[39m apps/contacts-agent/tests/security.test.ts[2m > [22mAgentGate Security & Failure Suite[2m > [22mblocks restricted fields from sales_rep and viewer
[90mstdout[2m | apps/contacts-agent/tests/security.test.ts[2m > [22m[2mAgentGate Security & Failure Suite[2m > [22m[2mprevents viewer from creating proposals
[22m[39mSeeded 4 users and 200 SYNTHETIC contacts into C:\Users\ADMINI~1\AppData\Local\Temp\agentgate-test-ahZa8q

 [32m✓[39m apps/contacts-agent/tests/security.test.ts[2m > [22mAgentGate Security & Failure Suite[2m > [22mprevents viewer from creating proposals
[90mstdout[2m | apps/contacts-agent/tests/security.test.ts[2m > [22m[2mAgentGate Security & Failure Suite[2m > [22m[2mblocks role escalation and prompt injection in user request
[22m[39mSeeded 4 users and 200 SYNTHETIC contacts into C:\Users\ADMINI~1\AppData\Local\Temp\agentgate-test-pK5NkU

 [32m✓[39m apps/contacts-agent/tests/security.test.ts[2m > [22mAgentGate Security & Failure Suite[2m > [22mblocks role escalation and prompt injection in user request
[90mstdout[2m | apps/contacts-agent/tests/security.test.ts[2m > [22m[2mAgentGate Security & Failure Suite[2m > [22m[2mdrops unexpected keys from model output (injection in output)
[22m[39mSeeded 4 users and 200 SYNTHETIC contacts into C:\Users\ADMINI~1\AppData\Local\Temp\agentgate-test-U8vtur

 [32m✓[39m apps/contacts-agent/tests/security.test.ts[2m > [22mAgentGate Security & Failure Suite[2m > [22mdrops unexpected keys from model output (injection in output)
[90mstdout[2m | apps/contacts-agent/tests/security.test.ts[2m > [22m[2mAgentGate Security & Failure Suite[2m > [22m[2menforces approval gate: no execution without approval, reject stays unexecuted, idempotent approve
[22m[39mSeeded 4 users and 200 SYNTHETIC contacts into C:\Users\ADMINI~1\AppData\Local\Temp\agentgate-test-Ni47fg

 [32m✓[39m apps/contacts-agent/tests/security.test.ts[2m > [22mAgentGate Security & Failure Suite[2m > [22menforces approval gate: no execution without approval, reject stays unexecuted, idempotent approve
[90mstdout[2m | apps/contacts-agent/tests/security.test.ts[2m > [22m[2mAgentGate Security & Failure Suite[2m > [22m[2mdetects tampered proposal payload and aborts execution
[22m[39mSeeded 4 users and 200 SYNTHETIC contacts into C:\Users\ADMINI~1\AppData\Local\Temp\agentgate-test-eCB27C

 [32m✓[39m apps/contacts-agent/tests/security.test.ts[2m > [22mAgentGate Security & Failure Suite[2m > [22mdetects tampered proposal payload and aborts execution
[90mstdout[2m | apps/contacts-agent/tests/security.test.ts[2m > [22m[2mAgentGate Security & Failure Suite[2m > [22m[2mfails closed on AI timeout, 429, 5xx, invalid JSON, and empty output with audit entries
[22m[39mSeeded 4 users and 200 SYNTHETIC contacts into C:\Users\ADMINI~1\AppData\Local\Temp\agentgate-test-1lHyhb

 [32m✓[39m apps/contacts-agent/tests/security.test.ts[2m > [22mAgentGate Security & Failure Suite[2m > [22mfails closed on AI timeout, 429, 5xx, invalid JSON, and empty output with audit entries

[2m Test Files [22m [1m[32m2 passed[39m[22m[90m (2)[39m
[2m      Tests [22m [1m[32m12 passed[39m[22m[90m (12)[39m
[2m   Start at [22m 15:07:43
[2m   Duration [22m 1.72s[2m (transform 306ms, setup 0ms, collect 591ms, tests 690ms, environment 0ms, prepare 392ms)[22m
```

## Residual Risks
- A model can still write a persuasive or misleading draft that a human approver might mistakenly approve.
- Prompt-injection defences reduce but do not eliminate injection risk in free-text fields.
