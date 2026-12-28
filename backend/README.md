# Referenzo Backend

## Testing

The backend test suite runs against a dedicated local **PostgreSQL 17** database named `referenzo_test` (SQLite is no longer used).

### Requirements

- Local PostgreSQL 17 listening on `localhost:5432` (or loopback `127.0.0.1` / `::1`).
- Dedicated test database: `referenzo_test` (owned by the local `referenzo` role).
- `TEST_DATABASE_URL` environment variable set in your shell or CI:

```text
TEST_DATABASE_URL=postgres://referenzo:<LOCAL_PASSWORD>@localhost:5432/referenzo_test?sslmode=disable
```

### Target Isolation

- Tests **require `TEST_DATABASE_URL`** and fail immediately if it is missing or invalid.
- **`DATABASE_URL` is never used as a test fallback.**
- `internal/platform/testdb` parses the URL and verifies the connected database identity before running tests (`referenzo_test`, role `referenzo`, PostgreSQL 17.x). Remote hosts (including Supabase) and `referenzo_dev` are rejected.

### Running Tests

Run the full backend suite sequentially across packages (`-p 1`):

```bash
go test -p 1 -count=1 -timeout 120s ./...
```

`-p 1` is required because `internal/app` integration tests share the single `referenzo_test` database and clean up tables between tests using FK-safe `DELETE` operations; running packages in parallel causes cross-package interference.

To run the test target guard unit tests independently (no database connection required):

```bash
go test -v -count=1 ./internal/platform/testdb
```
