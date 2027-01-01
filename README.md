# SafePRO GIGM API Server

Client API for GIG Mobility mileage, stop, and idle reports.

The server reads fleet data from the SafePRO tracking platform and publishes JSON endpoints for the client. The client authenticates with an `x-api-key` header. Platform login details stay on the server.

## Reports

Mileage:

- `GET /api/mileage` returns current odometer mileage for every device on the account
- `GET /api/mileage?imei=DEVICE_IMEI` returns one device in the GIG mileage format, including the legacy top-level keys
- `GET /api/mileage?date=YYYY-MM-DD` returns distance travelled that day for every device
- `GET /api/mileage?imei=DEVICE_IMEI&date=YYYY-MM-DD` returns one device for that day

A single-IMEI mileage response uses the same keys as the previous GIG mileage API, including `longitude`, `latitude`, `speed`, `device`, `time`, `cumulativeDistance`, `vehicles`, `scheduledMaintenance`, and `preventiveMaintenance`.

Stop and idle:

- `GET /api/stop-idle` returns today's stop and idle report for every device
- `GET /api/stop-idle?date=YYYY-MM-DD` returns that day's report for every device
- `GET /api/stop-idle?imei=DEVICE_IMEI` returns one device, including stop, idle, and ACC-off events
- `GET /api/stop-idle?imei=DEVICE_IMEI&date=YYYY-MM-DD` returns one device for that day, including events

A stop and idle response uses the same keys as the previous GIG idle/stop API, including `status`, `cause`, `generatedAt`, `reportDate`, `timezone`, `filters`, `summary`, `vehicles`, `dailyRollup`, `liveSnapshot`, `stopEvents`, `idleEvents`, and `accOffEvents`. A single-IMEI response also includes `filteredByImei`.

Dates use Africa/Lagos. If `date` is omitted on stop and idle, the server uses today.

## Setup

```bash
copy .env.example .env
npm install
npm test
npm start
```

Set these values in `.env`:

- `CLIENT_API_KEY` starting with `sp-key-`
- `PLATFORM_EMAIL`
- `PLATFORM_PASSWORD`
- `PLATFORM_BASE_URL=https://monitor.safepro.com.ng`

The local server listens on port `4080` by default. The client base URL is `https://api.server.safepro.com.ng`.

## Example

```bash
curl -H "x-api-key: YOUR_SP_KEY" "http://localhost:4080/api/mileage"
curl -H "x-api-key: YOUR_SP_KEY" "http://localhost:4080/api/stop-idle?imei=DEVICE_IMEI&date=2026-12-31"
```

`GET /health` does not require an API key.
