# Deploy SafePRO GIGM API Server to a VPS

Deploy the API as a Node process on the VPS, then put Nginx and HTTPS in front so GIG can call `https://api.server.safepro.com.ng`.

The earlier GIG API server was `root@174.138.190.174`. Use that machine only if `api.server.safepro.com.ng` is meant to live there. Point the domain’s A record at the VPS before requesting SSL.

## 1. Copy the project to the VPS

Upload the app, but leave out `node_modules`. Include `.env`.

On the VPS:

```bash
mkdir -p /var/www/safepro_gigm_api_server
cd /var/www/safepro_gigm_api_server
```

Then copy the project files into that folder with FileZilla or `scp`.

## 2. Set production values in `.env`

```env
NODE_ENV=production
PORT=4080
APP_TIMEZONE=Africa/Lagos
CLIENT_API_KEY=sp-key-replace-me
PLATFORM_BASE_URL=https://monitor.safepro.com.ng
PLATFORM_EMAIL=tracking@giggroup.com
PLATFORM_PASSWORD=your-platform-password
REPORT_BATCH_SIZE=40
PLATFORM_TIMEOUT_MS=60000
```

Keep this file on the server only. Do not put it in git.

## 3. Install Node 20+ and start the API

```bash
cd /var/www/safepro_gigm_api_server
npm install
npm test
npm install -g pm2
pm2 start npm --name safepro-gigm-api -- start
pm2 save
pm2 startup
```

Check it locally on the VPS:

```bash
curl http://127.0.0.1:4080/health
curl -H "x-api-key: YOUR_SP_KEY" \
  "http://127.0.0.1:4080/api/mileage?imei=358657104989996"
```

## 4. Publish it with Nginx

Create `/etc/nginx/sites-available/api.server.safepro.com.ng`:

```nginx
server {
    listen 80;
    server_name api.server.safepro.com.ng;

    location / {
        proxy_pass http://127.0.0.1:4080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
```

The 300 second timeout matters because a full-account dated report can take about 90 seconds.

```bash
ln -s /etc/nginx/sites-available/api.server.safepro.com.ng /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
```

## 5. Add HTTPS

```bash
apt install certbot python3-certbot-nginx
certbot --nginx -d api.server.safepro.com.ng
```

## 6. Hand this to the client

- Base URL: `https://api.server.safepro.com.ng`
- Header: `x-api-key: sp-key-...`
- Examples:
  - `GET /api/mileage`
  - `GET /api/mileage?imei=DEVICE_IMEI&date=2026-12-31`
  - `GET /api/stop-idle?date=2026-12-31`
  - `GET /api/stop-idle?imei=DEVICE_IMEI&date=2026-12-31`

Open firewall ports `80` and `443`. Leave `4080` closed to the public internet.
