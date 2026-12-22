# Ops Queue

A small request triage app for the QuickOps Full Stack Engineer assessment. Coordinators can add requests, filter the queue, and assign work to agents. When a request can't be assigned, the app records why.

![The queue after a run](docs/queue.png)

There is also a [narrow-screen screenshot](docs/queue-mobile.png).

## Setup

You need Node.js 22.13 or newer, because the app uses Node's built-in SQLite module.

```
npm install
npm run dev
```

Open http://localhost:3000. For a production build, use `npm run build` and then `npm start`.

The database is created at `data/ops-queue.db` and seeded from `data/seed.json` the first time the app needs it. To reset it, stop the server and delete the database file. Set `DATABASE_PATH` to store it somewhere else.

## Tests

```
npm test
npm run typecheck
```

- `tests/assignment.test.ts`: ordering, skills, capacity and tie-breaks
- `tests/validation.test.ts`: accepted and rejected input
- `tests/store.test.ts`: the seed data from start to finish, repeat runs, and reopening the database

## API

| Method and path | What it does |
| --- | --- |
| `GET /api/agents` | Lists agents with their skills, capacity and remaining points |
| `GET /api/requests` | Lists requests with `assignedAgentId` and `unassignedReason` |
| `POST /api/requests` | Creates a request and returns it with status 201 |
| `POST /api/assignments/run` | Runs the assignment and returns a summary |

Body for creating a request:

```json
{ "title": "Fix login", "priority": 1, "skill": "api", "effortPoints": 2 }
```

The run summary for the seed data has `assignedCount: 6` and `unassignedIds: ["R105", "R106", "R108"]`. It also has `assigned` (request and agent pairs) and `unassigned` (request and reason pairs).

Errors look like `{ "error": { "message": "...", "fields": { "title": "..." } } }`. Malformed JSON and invalid fields return 400. Unexpected failures return 500.

## Design Notes

**Data model.** The app has two tables: `agents` and `requests`. Each request stores its `assigned_agent_id` and `unassigned_reason`. Remaining capacity is calculated from assigned requests rather than stored, so it can't get out of sync.

**Algorithm.** `planAssignments` in `lib/assignment.ts` works without database access. It subtracts existing assignments from each agent's capacity, sorts the unassigned requests, and handles them one at a time. The store reads the data, calls the function, and saves the result in a single write transaction. That way, two runs can't use the same remaining capacity.

**Assumptions.**

- Capacity is a fixed total. Requests can't be completed, so points are never freed.
- Unassigned requests are looked at again on every run, and their reason is updated if it changes.
- A request that no run has looked at yet has no reason. The UI shows it as "Not run yet", and the Unassigned filter includes it.
- IDs are compared by number, so R99 comes before R101. New IDs continue from the highest one in use.
- Titles are trimmed before their length is checked. Numbers sent as strings are rejected.

**Next step.** Let coordinators mark requests as done, freeing up an agent's points so a later run can pick up requests that were left unassigned for `no_capacity`.



## Status

All the required behaviour is in place. There are no known incomplete items.

Time spent: _to be filled in before submitting_
