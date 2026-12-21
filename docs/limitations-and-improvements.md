# Limitations and Prioritized Improvements

## Known Limitations
1. **No enterprise IdP**: Uses local `scrypt` password hashes and HMAC cookies rather than OIDC/SAML.
2. **JSON-file storage**: Suitable for a single-process prototype, not concurrent production workloads.
3. **Human-in-the-loop persuasion risk**: A model can still draft a misleading or inappropriate message that a human approver might mistakenly approve.
4. **Prompt-injection defences**: Delimiters, pattern detection, and strict output schemas reduce risk but do not eliminate all possible injection vectors.
5. **Basic rate limiting**: In-memory per-IP login rate limiting only.

## Prioritized Improvements
1. Replace JSON stores with Postgres + row-level security.
2. Integrate enterprise SSO (OIDC) and hardware-backed session keys.
3. Add outbound content DLP/policy scanning on drafted messages before human review.
4. Add distributed rate limiting and structured OpenTelemetry tracing.

