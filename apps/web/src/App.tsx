import React, { useEffect, useState } from 'react';
import { apiFetch, setCsrfToken } from './api';

type Page = 'assistant' | 'approvals' | 'outbox' | 'audit' | 'architecture';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  team: string;
  region: string;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [page, setPage] = useState<Page>('assistant');
  const [email, setEmail] = useState('rep@vision71.synth');
  const [password, setPassword] = useState('AgentGate!2026');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Assistant state
  const [prompt, setPrompt] = useState('Follow up with contacts I have not spoken to in 60 days');
  const [assistantResult, setAssistantResult] = useState<any>(null);

  // Data lists
  const [proposals, setProposals] = useState<any[]>([]);
  const [outbox, setOutbox] = useState<any[]>([]);
  const [audit, setAudit] = useState<{ entries: any[]; chainStatus: any } | null>(null);

  useEffect(() => {
    apiFetch<{ user: User; csrfToken: string }>('/api/me')
      .then((res) => {
        setUser(res.user);
        setCsrfToken(res.csrfToken);
      })
      .catch(() => setUser(null));
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User; csrfToken: string }>('/api/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      setUser(res.user);
      setCsrfToken(res.csrfToken);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await apiFetch('/api/logout', { method: 'POST' });
    setUser(null);
    setCsrfToken('');
  }

  async function runAssistant(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/assistant', {
        method: 'POST',
        body: JSON.stringify({ request: prompt })
      });
      setAssistantResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadProposals() {
    try {
      const res = await apiFetch<{ proposals: any[] }>('/api/proposals');
      setProposals(res.proposals);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function loadOutbox() {
    try {
      const res = await apiFetch<{ outbox: any[] }>('/api/outbox');
      setOutbox(res.outbox);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function loadAudit() {
    try {
      const res = await apiFetch<{ entries: any[]; chainStatus: any }>('/api/audit');
      setAudit(res);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function approveProposal(id: string) {
    setError('');
    try {
      await apiFetch(`/api/proposals/${id}/approve`, { method: 'POST', body: '{}' });
      await loadProposals();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function rejectProposal(id: string) {
    setError('');
    try {
      await apiFetch(`/api/proposals/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Rejected by reviewer in UI' })
      });
      await loadProposals();
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (!user) return;
    if (page === 'approvals') loadProposals();
    if (page === 'outbox') loadOutbox();
    if (page === 'audit') loadAudit();
  }, [page, user]);

  return (
    <div>
      {/* <div className="banner">
        SYNTHETIC DATA ONLY — NO REAL CONTACTS, NO MESSAGES ARE EVER SENT
      </div> */}

      {!user ? (
        <div className="container" style={{ maxWidth: 420, marginTop: 60 }}>
          <div className="card">
            <h2>AgentGate Login</h2>
            {error && <div className="error">{error}</div>}
            <form onSubmit={handleLogin}>
              <label>Email</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} />
              <label>Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="primary" type="submit" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
            <p style={{ fontSize: 12, color: '#64748b', marginTop: 12 }}>
              Seeded users: admin@vision71.synth, manager@vision71.synth, rep@vision71.synth, viewer@vision71.synth
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="topbar">
            <div>
              <strong>AgentGate</strong> <span className="badge">{user.role}</span>
            </div>
            <div className="nav">
              <button className={page === 'assistant' ? 'active' : ''} onClick={() => setPage('assistant')}>Assistant</button>
              <button className={page === 'approvals' ? 'active' : ''} onClick={() => setPage('approvals')}>Approvals</button>
              <button className={page === 'outbox' ? 'active' : ''} onClick={() => setPage('outbox')}>Outbox</button>
              {user.role === 'admin' && (
                <button className={page === 'audit' ? 'active' : ''} onClick={() => setPage('audit')}>Audit</button>
              )}
              <button className={page === 'architecture' ? 'active' : ''} onClick={() => setPage('architecture')}>Architecture</button>
              <button onClick={handleLogout}>Logout</button>
            </div>
          </div>

          <div className="container">
            {error && <div className="error">{error}</div>}

            {page === 'assistant' && (
              <div className="card">
                <h3>Follow-up Assistant</h3>
                <form onSubmit={runAssistant}>
                  <textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
                  <button className="primary" type="submit" disabled={loading}>
                    {loading ? 'Running...' : 'Draft Follow-up Proposal'}
                  </button>
                </form>

                {assistantResult && (
                  <div style={{ marginTop: 16 }}>
                    <p><strong>Summary:</strong> {assistantResult.summary}</p>
                    {assistantResult.proposal && (
                      <div className="card" style={{ background: '#f8fafc' }}>
                        <span className="badge pending">PENDING APPROVAL</span>
                        <p><strong>Proposal ID:</strong> {assistantResult.proposal.id}</p>
                        <p><strong>Recipients:</strong> {assistantResult.proposal.payload.recipientIds.join(', ')}</p>
                        <p><strong>Drafted Message:</strong> {assistantResult.proposal.payload.messageText}</p>
                      </div>
                    )}
                    <h4>Permitted Contacts Returned ({assistantResult.contacts.length})</h4>
                    <table>
                      <thead>
                        <tr><th>ID</th><th>Name</th><th>Company</th><th>Last Contact</th></tr>
                      </thead>
                      <tbody>
                        {assistantResult.contacts.map((c: any) => (
                          <tr key={c.id}>
                            <td>{c.id}</td><td>{c.name}</td><td>{c.company}</td><td>{c.lastContactDate ?? 'null'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {page === 'approvals' && (
              <div className="card">
                <h3>Pending &amp; Recent Proposals</h3>
                {proposals.length === 0 ? <p>No proposals.</p> : proposals.map((p) => (
                  <div key={p.id} className="card">
                    <span className={`badge ${p.status}`}>{p.status.toUpperCase()}</span>
                    <p><strong>ID:</strong> {p.id} | <strong>Requester:</strong> {p.requesterId} ({p.requesterRole})</p>
                    <p><strong>Recipients:</strong> {p.payload.recipientIds.join(', ')}</p>
                    <p><strong>Message:</strong> {p.payload.messageText}</p>
                    {p.status === 'pending' && (user.role === 'admin' || user.role === 'manager') && (
                      <div>
                        <button className="primary" onClick={() => approveProposal(p.id)}>Approve &amp; Simulate</button>
                        <button className="danger" onClick={() => rejectProposal(p.id)}>Reject</button>
                      </div>
                    )}
                    {p.status === 'pending' && user.role !== 'admin' && user.role !== 'manager' && (
                      <p style={{ fontSize: 12, color: '#64748b' }}>Awaiting approval from a manager or admin.</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {page === 'outbox' && (
              <div className="card">
                <h3>Simulated Outbox</h3>
                {outbox.length === 0 ? <p>No simulated messages yet.</p> : outbox.map((o) => (
                  <div key={o.id} className="card">
                    <span className="badge simulated">{o.label}</span>
                    <p><strong>Recipients:</strong> {o.recipientIds.join(', ')}</p>
                    <p><strong>Message:</strong> {o.messageText}</p>
                    <p style={{ fontSize: 12, color: '#64748b' }}>Approved by {o.approvedBy} at {o.createdAt}</p>
                  </div>
                ))}
              </div>
            )}

            {page === 'audit' && audit && (
              <div className="card">
                <h3>Audit Log (Chain Valid: {audit.chainStatus.valid ? 'YES' : 'NO'})</h3>
                <table>
                  <thead>
                    <tr><th>Time</th><th>User</th><th>Tools</th><th>Proposal</th><th>Outcome</th><th>Cost</th></tr>
                  </thead>
                  <tbody>
                    {audit.entries.map((e) => (
                      <tr key={e.id}>
                        <td>{e.timestamp.slice(11, 19)}</td>
                        <td>{e.userId} ({e.userRole})</td>
                        <td>{e.toolsCalled.join(', ')}</td>
                        <td>{e.proposalId ?? '-'}</td>
                        <td>{e.approvalDecision ?? e.executionOutcome ?? '-'}</td>
                        <td>\${e.costUsd.toFixed(6)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {page === 'architecture' && (
              <div className="card">
                <h3>Permission &amp; Approval Flow</h3>
                <ol>
                  <li>User authenticates via scrypt + signed httpOnly cookie + CSRF token.</li>
                  <li>Server enforces row-level &amp; field-level filtering in code BEFORE building the AI prompt.</li>
                  <li>Untrusted contact data is delimited; AI model returns a strict JSON draft only.</li>
                  <li>Server stores a pending proposal with a SHA-256 payload hash.</li>
                  <li>Human approver reviews exact recipients &amp; message, then approves or rejects.</li>
                  <li>Server re-verifies hash, expiry, and permissions, then writes once to the simulated outbox.</li>
                </ol>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

