# MIU Backend

Initial Phase 2 Express application. Database, authentication, and other feature
modules are not connected yet.

## Local setup

From `backend/`, install the locked dependencies with `npm ci`, then run
`npm start`. The default URL is `http://localhost:3099`. An optional `PORT`
environment variable overrides port 3099. Stop the server with Ctrl+C.

## Health check

`GET /api/v1/health` returns HTTP 200 with:

```json
{
  "status": "ok",
  "message": "MIU backend is running"
}
```

This public endpoint checks that the application responds. It does not check
PostgreSQL connectivity or indicate production readiness.

PowerShell manual check while the server is running:

```powershell
Invoke-RestMethod http://localhost:3099/api/v1/health
```

Automated backend tests are not configured yet.
