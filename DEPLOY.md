# Deploy SafePRO GIGM API Server to a VPS

This guide takes a blank Ubuntu VPS and publishes the API at `https://api.server.safepro.com.ng`.

Do the steps in order. Copy each command, paste it into the VPS terminal, and press Enter. Wait for a command to finish before running the next one.

The earlier GIG API server was `root@174.138.190.174`. Use that machine only if `api.server.safepro.com.ng` is meant to live there.

## What you need before you start

- A VPS with Ubuntu, a public IP address, and the root password or SSH key
- Access to the DNS settings for `safepro.com.ng`
- The GitHub repository: `https://github.com/elektran-services/gigm-api.git`
- The production values for `.env`: client API key, platform email, and platform password

## 1. Point the domain at the VPS

1. Sign in to the DNS panel for `safepro.com.ng`.
2. Create an **A record**:
   - Host / name: `api.server`
   - Value: the VPS public IP address
   - TTL: leave the default
3. Wait until the name resolves. On your own computer, run:

```bash
ping api.server.safepro.com.ng
```

The reply should show the VPS IP address. If it does not, wait a few minutes and try again. HTTPS setup later will fail if DNS is not pointing at this VPS.

## 2. Log in to the VPS

On Windows, open PowerShell and connect. Replace `YOUR_VPS_IP` with the server IP:

```powershell
ssh root@YOUR_VPS_IP
```

If this is the first connection, type `yes` when asked to continue. Then enter the root password.

You should now see a prompt on the VPS, similar to `root@server:~#`. All remaining commands in this guide are run on the VPS, unless a step says otherwise.

If you are not logged in as `root`, add `sudo` in front of commands that install software or edit system files.

## 3. Update Ubuntu

```bash
apt update
apt upgrade -y
```

If a screen asks about restarting services, accept the default and continue.

## 4. Install the tools this project needs

```bash
apt install -y git curl ca-certificates gnupg nginx ufw
```

Check that Git and Nginx installed:

```bash
git --version
nginx -v
```

Both commands should print a version number.

## 5. Install Node.js 20

This API needs Node.js 20 or newer. Ubuntu’s default Node package is often too old, so install Node.js 20 from the NodeSource repository.

Add the NodeSource repository:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
```

Install Node.js and npm:

```bash
apt install -y nodejs
```

Confirm the versions:

```bash
node -v
npm -v
```

`node -v` must print `v20` or higher, for example `v20.19.0`. If it prints `v18` or `v12`, stop and repeat this step. Do not continue with an older Node version.

## 6. Clone the project from GitHub

```bash
mkdir -p /var/www
cd /var/www
git clone https://github.com/elektran-services/gigm-api.git safepro_gigm_api_server
cd /var/www/safepro_gigm_api_server
```

Confirm the files arrived:

```bash
ls
```

You should see `package.json`, `src`, `README.md`, and `DEPLOY.md`.

If the repository is private, GitHub will ask for credentials. Use a GitHub personal access token as the password, or add a deploy key to the VPS first.

`.env` is not stored in GitHub. You will create it in the next step.

## 7. Create the production `.env` file

Open a new file:

```bash
nano /var/www/safepro_gigm_api_server/.env
```

Paste this into the editor, then replace the placeholder values with the real ones:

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

Replace:

- `sp-key-replace-me` with the real client key. It must start with `sp-key-`.
- `your-platform-password` with the SafePRO platform password for `tracking@giggroup.com`.

Save and exit nano:

1. Press `Ctrl+O`
2. Press Enter to confirm the file name
3. Press `Ctrl+X`

Protect the file so only root can read it:

```bash
chmod 600 /var/www/safepro_gigm_api_server/.env
```

Confirm the file exists:

```bash
ls -l /var/www/safepro_gigm_api_server/.env
```

Do not commit this file to GitHub.

## 8. Install the project packages and run tests

```bash
cd /var/www/safepro_gigm_api_server
npm install --include=dev
npm test
```

`npm install --include=dev` is required because the start command uses `tsx`, which is installed as a development package.

The test command should end with `fail 0`. If tests fail, stop and fix that before starting the API.

## 9. Start the API with PM2

PM2 keeps the API running after you close the terminal, and starts it again if the VPS reboots.

Install PM2:

```bash
npm install -g pm2
```

Start the API:

```bash
cd /var/www/safepro_gigm_api_server
pm2 start npm --name safepro-gigm-api -- start
```

Check that it is online:

```bash
pm2 status
```

`safepro-gigm-api` should show `online`.

Save the process list:

```bash
pm2 save
```

Make PM2 start on boot:

```bash
pm2 startup
```

That command prints one extra command that begins with `sudo env PATH=...`. Copy that printed command, paste it into the terminal, and press Enter. Then run:

```bash
pm2 save
```

## 10. Check the API on the VPS

Install is not finished until these local checks succeed.

Health check:

```bash
curl http://127.0.0.1:4080/health
```

Expected result:

```json
{"status":"ok"}
```

Mileage check. Replace `YOUR_SP_KEY` with the same value as `CLIENT_API_KEY` in `.env`:

```bash
curl -H "x-api-key: YOUR_SP_KEY" "http://127.0.0.1:4080/api/mileage?imei=358657104989996"
```

You should get JSON with `"status":"ok"` and the device details. If you get `UNAUTHORIZED`, the API key in the command does not match `.env`.

If the health check fails, inspect the logs:

```bash
pm2 logs safepro-gigm-api --lines 50
```

## 11. Open the firewall

Allow SSH, HTTP, and HTTPS. Do not open port `4080` to the public internet. Nginx will forward public traffic to the API internally.

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
ufw status
```

`ufw status` should show `22`, `80`, and `443` allowed.

## 12. Publish the API with Nginx

Create the Nginx site file:

```bash
nano /etc/nginx/sites-available/api.server.safepro.com.ng
```

Paste this whole block:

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

Save and exit nano with `Ctrl+O`, Enter, then `Ctrl+X`.

The 300 second timeout is required because a full-account dated report can take about 90 seconds.

Enable the site:

```bash
ln -s /etc/nginx/sites-available/api.server.safepro.com.ng /etc/nginx/sites-enabled/
```

If Ubuntu’s default site is still enabled, disable it so it does not catch this domain:

```bash
rm -f /etc/nginx/sites-enabled/default
```

Test the Nginx config and reload:

```bash
nginx -t
systemctl reload nginx
```

`nginx -t` must say `syntax is ok` and `test is successful`.

Check HTTP from the VPS:

```bash
curl http://api.server.safepro.com.ng/health
```

Expected result:

```json
{"status":"ok"}
```

## 13. Add HTTPS

Install Certbot:

```bash
apt install -y certbot python3-certbot-nginx
```

Request the certificate:

```bash
certbot --nginx -d api.server.safepro.com.ng
```

When Certbot asks:

1. Enter an email address for renewal notices
2. Agree to the terms
3. Choose the option to redirect HTTP to HTTPS if it asks

Check HTTPS:

```bash
curl https://api.server.safepro.com.ng/health
```

Expected result:

```json
{"status":"ok"}
```

Certbot renews the certificate automatically. You can test renewal with:

```bash
certbot renew --dry-run
```

## 14. Hand this to the client

Give the client:

- Base URL: `https://api.server.safepro.com.ng`
- Header: `x-api-key` = the `CLIENT_API_KEY` value from `.env`

Example requests:

```bash
curl -H "x-api-key: YOUR_SP_KEY" "https://api.server.safepro.com.ng/api/mileage"
curl -H "x-api-key: YOUR_SP_KEY" "https://api.server.safepro.com.ng/api/mileage?imei=DEVICE_IMEI&date=2026-12-31"
curl -H "x-api-key: YOUR_SP_KEY" "https://api.server.safepro.com.ng/api/stop-idle?date=2026-12-31"
curl -H "x-api-key: YOUR_SP_KEY" "https://api.server.safepro.com.ng/api/stop-idle?imei=DEVICE_IMEI&date=2026-12-31"
```

Available endpoints:

- `GET /api/mileage`
- `GET /api/mileage?imei=DEVICE_IMEI`
- `GET /api/mileage?date=YYYY-MM-DD`
- `GET /api/mileage?imei=DEVICE_IMEI&date=YYYY-MM-DD`
- `GET /api/stop-idle`
- `GET /api/stop-idle?date=YYYY-MM-DD`
- `GET /api/stop-idle?imei=DEVICE_IMEI`
- `GET /api/stop-idle?imei=DEVICE_IMEI&date=YYYY-MM-DD`

## 15. Update the project from GitHub

When a new version is pushed to GitHub, log in to the VPS again and run these commands in order.

```bash
ssh root@YOUR_VPS_IP
```

Go to the project folder:

```bash
cd /var/www/safepro_gigm_api_server
```

Download the latest code:

```bash
git pull origin main
```

Install any new packages:

```bash
npm install --include=dev
```

Run tests:

```bash
npm test
```

If `.env.example` gained a new setting, add that setting to `.env` before restarting:

```bash
nano /var/www/safepro_gigm_api_server/.env
```

Restart the API:

```bash
pm2 restart safepro-gigm-api
```

Confirm it is healthy:

```bash
pm2 status safepro-gigm-api
curl http://127.0.0.1:4080/health
curl https://api.server.safepro.com.ng/health
```

`git pull` does not replace `.env`. Production secrets stay on the server.

If `git pull` reports a conflict, stop and resolve it before restarting PM2. Do not delete `.env`.
