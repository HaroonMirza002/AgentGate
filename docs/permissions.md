# Permissions & Limits

## Roles
| Role | Contact Row Access | Field Tiers | Can Draft/Propose | Can Approve/Execute | Can View Audit |
| --- | --- | --- | --- | --- | --- |
| `admin` | All contacts | `public`, `internal`, `restricted` | Yes | Yes | Yes |
| `manager` | Same `team` OR `region` | `public`, `internal` (incl. `teamNotes`) | Yes | Yes | No |
| `sales_rep` | `ownerId === userId` OR same `team` & `region` | `public`, `ownNotes` | Yes | No | No |
| `viewer` | Same `region` | `public` only | No | No | No |

## Field Sensitivity (`apps/contacts-agent/src/domain/schema.ts`)
- **public**: `id`, `synthetic`, `name`, `company`, `roleTitle`, `email`, `lastContactDate`
- **internal**: `ownerId`, `team`, `region`, `ownNotes` (rep+), `teamNotes` (manager+)
- **restricted**: `doNotContactReason`, `contractValueUsd` (`admin` only)

## Permitted Tools
- `search_contacts` (read, max 10 records)
- `get_contact` (read)
- `draft_followup` (AI, read-only)
- `propose_followup` (creates pending proposal)
- `execute_followup` (server-only, requires approved proposal, writes to simulated outbox)

## Not Permitted
Deleting/editing contacts, bulk exporting, reading other users' private notes, reading restricted fields, sending real messages, changing roles, or calling external URLs other than the AI API.

