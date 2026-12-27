# Deploy — Azure VM

How the live app is set up and shipped (D-003, D-006). You do the steps in Azure and
GitHub once; after that, every merge to `main` deploys itself:

```text
merge to main → ci (tests, prod-check) green → deploy workflow:
  build images → push to GHCR → ssh (deploy key) → /opt/cake/deploy.sh <sha> → smoke.sh on the live URL
```

Secrets never go in the repo. They live in two places only: the server's
`/opt/cake/.env` and GitHub → Settings → Environments → `production`.

---

## 1. Azure account and budget alert

1. Activate **Azure for Students** (azure.microsoft.com/free/students) with your university account.
2. Portal → **Cost Management + Billing → Budgets → Add**: amount e.g. **$10**/month, alerts at
   **50 %, 80 %, 100 %** to your email. Do this before creating anything.

## 2. SSH key for you (on your laptop)

```bash
ssh-keygen -t ed25519 -f ~/.ssh/cake_azure -C "cake-azure-admin"
cat ~/.ssh/cake_azure.pub        # you paste this into Azure in step 3
```

This key is for you only. GitHub gets a different one (step 6).

## 3. Create the VM

Portal → **Virtual machines → Create → Azure virtual machine**:

| Field | Value |
|---|---|
| Resource group | new: `cake-rg` |
| Virtual machine name | `cake-vm` |
| Region | a European region with capacity for student accounts: **Sweden Central** (used here), else Poland Central, Germany West Central, North Europe; West Europe is often full |
| Image | **Ubuntu Server 24.04 LTS - x64 Gen2** |
| Size | **Standard_B2ats_v2** (2 vCPU AMD, 1 GiB, x64; free tier). **Standard_B1s** (1 vCPU, 1 GiB) also works where offered. Not B2pts_v2: it is ARM, and the images are x64 only. Size → See all sizes, clear the filters, search by name |
| Authentication | **SSH public key**; username `azureuser`; key source: use existing public key → paste `cake_azure.pub` |
| Public inbound ports | allow **SSH (22), HTTP (80), HTTPS (443)** (the portal warns about SSH open to the internet: expected, see below) |
| OS disk | Standard SSD, default size |
| Management → Auto-shutdown | **Off** (the app must be up on demo day) |

Review + create. Port 22 stays open to the internet on purpose: GitHub's runners need it. Login is
by key only (Azure turns password login off for key-based VMs).

## 4. Static IP and DNS name

VM → **Networking → the public IP address**:

1. **Configuration → Assignment: Static** → Save.
2. **Configuration → DNS name label**: e.g. `cake-ana` → Save.
   Your domain is now `cake-ana.<region>.cloudapp.azure.com` (shown on that page). This is `APP_DOMAIN`.

Check from your laptop:

```bash
ssh -i ~/.ssh/cake_azure azureuser@<APP_DOMAIN>
```

## 5. Prepare the VM (in that SSH session)

**Swap (2 GB)** — the VM has 1 GB RAM:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

**Docker** (official packages):

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker azureuser
exit        # log in again so the docker group applies
```

**App folder, deploy script and production config:**

```bash
ssh -i ~/.ssh/cake_azure azureuser@<APP_DOMAIN>
sudo install -d -o azureuser -g azureuser -m 750 /opt/cake && cd /opt/cake
RAW=https://raw.githubusercontent.com/aalexandraioana/cake-shop-ordering-system-web/main
curl -fsSL $RAW/deploy/deploy.sh -o deploy.sh && chmod 750 deploy.sh
curl -fsSL $RAW/.env.production.example -o .env && chmod 600 .env
nano .env
```

Fill in `.env`:

| Variable | Value |
|---|---|
| `APP_DOMAIN` | your domain from step 4 |
| `APP_URL` | `https://<APP_DOMAIN>` |
| `SANCTUM_STATEFUL_DOMAINS` | the same as `APP_DOMAIN` |
| `APP_KEY` | output of `echo "base64:$(openssl rand -base64 32)"` |
| `DB_PASSWORD` | output of `openssl rand -hex 24` |
| `TEST_PASSWORD_OWNER`, `_CONFECTIONER`, `_COURIER`, `_CUSTOMER` | four different passwords (e.g. `openssl rand -hex 10`); keep them, step 7 needs them |

Never change `APP_KEY` or `DB_PASSWORD` after the first deploy (sessions and the database depend on them).

## 6. Deploy key for GitHub (restricted)

On your laptop:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/cake_deploy -N "" -C "github-deploy"
cat ~/.ssh/cake_deploy.pub
```

On the VM, add **one line** to `~/.ssh/authorized_keys` (replace the key part with your `cake_deploy.pub`):

```text
command="/opt/cake/deploy.sh",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ssh-ed25519 AAAA… github-deploy
```

With this, the GitHub key can only run `deploy.sh`, which accepts nothing but a commit SHA.
Check from your laptop — this must print the refusal, not a shell:

```bash
ssh -i ~/.ssh/cake_deploy azureuser@<APP_DOMAIN> hello
# deploy.sh: expected a 40-character commit SHA
```

Host fingerprint for GitHub (laptop):

```bash
ssh-keyscan <APP_DOMAIN> 2>/dev/null
```

## 7. GitHub environment `production`

GitHub → repo → **Settings → Environments → New environment** → `production`.

**Environment variables** (not secret):

| Name | Value |
|---|---|
| `APP_DOMAIN` | your domain |
| `VM_USER` | `azureuser` |
| `VM_KNOWN_HOSTS` | the whole output of `ssh-keyscan` (step 6) |

**Environment secrets:**

| Name | Value |
|---|---|
| `VM_SSH_KEY` | the whole content of `~/.ssh/cake_deploy` (the private key, including the BEGIN/END lines) |
| `TEST_PASSWORD_OWNER`, `_CONFECTIONER`, `_COURIER`, `_CUSTOMER` | the same values as in the server `.env` |

Then delete the private deploy key from your laptop if you like (`rm ~/.ssh/cake_deploy`): GitHub has it, and you
can always make a new one.

## 8. Make the images public (once)

GHCR creates new images as private, and only the web page can change that. After the deploy workflow has run
once on `main` (it pushes the images even before the VM exists):

GitHub → your profile → **Packages** → `cake-shop-ordering-system-web/backend` → **Package settings →
Change visibility → Public**. The same for `cake-shop-ordering-system-web/web`.

## 9. First deploy and checks

GitHub → **Actions → deploy → the last run → Re-run all jobs**. It must end green, with every smoke line PASS.
Then:

- Open `https://<APP_DOMAIN>` in your browser and on your phone; log in with each test account.
- Reboot test: `ssh -i ~/.ssh/cake_azure azureuser@<APP_DOMAIN> sudo reboot`, wait two minutes, then
  `TEST_PASSWORD_OWNER=… scripts/smoke.sh https://<APP_DOMAIN>` from the repo: all PASS.

## 10. Emails through Brevo (D-023)

The worker sends the customers' emails (the sign-up's confirmation link; an order confirmed, changed, cancelled, in
production, ready for pickup, on the way or not delivered) through
Brevo. Until this step is done, a new customer gets no confirmation link and so cannot order (D-021); accounts made
before plan 10b are confirmed already, and their order emails fail in the worker (Troubleshooting).

1. Create the project's own email address (for example a new Gmail account). It is the sender customers see; nobody
   else needs its password.
2. Create a free Brevo account at brevo.com (300 emails a day) with that address.
3. In Brevo: **Senders, domains & dedicated IPs → Senders → Add a sender**: name `Cofetăria Doi Frați`, the address from
   step 1. Open that inbox and confirm with the code or link Brevo sends.
4. In Brevo: **SMTP & API → SMTP → Generate a new SMTP key**. Copy the key (shown once) and the **Login** on that page.
   In Brevo's settings for transactional email, turn **open and click tracking off**: otherwise Brevo rewrites the
   links to its own domain and follows customers' clicks.
5. On the VM, `nano /opt/cake/.env` and fill in (the rest of the `MAIL_*` lines are already right):

| Variable | Value |
|---|---|
| `MAIL_USERNAME` | the SMTP **Login** from step 4 (not your Brevo account email) |
| `MAIL_PASSWORD` | the SMTP key from step 4 |
| `MAIL_FROM_ADDRESS` | the address from step 1 |

   A server `.env` made before plan 10 has no `MAIL_*` lines: copy all of them from `.env.production.example`.
   Also check `APP_URL` is `https://<APP_DOMAIN>`: the emails' links are built from it, and the stack will not start without it.
6. Restart so the containers read it: `cd /opt/cake && docker compose -f docker-compose.prod.yml up -d`.
7. Check: on the live site, sign up with an address you can read, open "Confirmă adresa" from the email it gets, place an order, and look for
   "Comanda nr. … e confirmată" (also in Spam). Check the **From** address that arrived is the one from step 1: Brevo may
   rewrite a free-mail sender. Then cancel it, for the second email.

Replies go to the project's inbox (step 1); the emails ask customers not to reply. Read it now and then, or forward it
to the shop.

Without our own domain Brevo cannot sign emails for the sender's domain, so some may land in Spam; a free address
(such as Gmail) as the sender makes that more likely.

---

## Day to day

- **Deploy:** merge a PR into `main`. Watch: `gh run list -w deploy -L 3`.
- **Live check:** `scripts/smoke.sh https://<APP_DOMAIN>` (passwords from the environment).
- **Rollback** to an earlier commit: re-run that commit's deploy run in GitHub Actions, or
  `ssh -i ~/.ssh/cake_azure azureuser@<APP_DOMAIN> 'SSH_ORIGINAL_COMMAND=<sha> /opt/cake/deploy.sh'`.
- **Logs:** `ssh … 'cd /opt/cake && docker compose -f docker-compose.prod.yml logs --tail 100 app'`.
- **Product photos** (D-039) are in the Docker volume `cake_product_photos`, kept across deploys and reboots.
  Customers' reference photos (D-037) are in `cake_customer_photos`, which only the app and scheduler containers mount; the
  scheduler deletes them, with the delivery photos, 30 days after the order ends (D-028). Neither volume nor
  the database (`cake_pgdata`) has a backup. `docker compose … down -v` deletes all three: never run it on the VM.
- **Scheduled jobs** (`backend/routes/console.php`): `orders:advance` every 5 minutes, which acts from 10:00, and
  `photos:delete-old` at 03:30. Both can be run by hand, and again: `docker compose -f docker-compose.prod.yml exec scheduler php artisan orders:advance`.
  When one fails, `docker compose -f docker-compose.prod.yml logs scheduler` has "Scheduled job failed" with what it said.
- **Updating `deploy.sh` on the VM** (only when `deploy/deploy.sh` changes): repeat its `curl` line from step 5.
- **The morning of the demo:** open the URL and run `smoke.sh` (Lab 2, deploy rule 9).

## Troubleshooting

| Symptom | Cause |
|---|---|
| deploy: `pull access denied` | images still private (step 8) |
| deploy: `Host key verification failed` | `VM_KNOWN_HOSTS` missing or from another host (step 6) |
| deploy: `Permission denied (publickey)` | `VM_SSH_KEY` is not the private half of the key in `authorized_keys` |
| smoke: login FAIL, everything else PASS | `TEST_PASSWORD_*` differ between GitHub and the server `.env` |
| browser: certificate error right after the first deploy | Caddy is still getting the certificate; wait a minute (ports 80 and 443 must be open) |
| login works, then `/api/me` is 401 | `SANCTUM_STATEFUL_DOMAINS` is not exactly `APP_DOMAIN` |
| no email arrives | worker log: `docker compose -f docker-compose.prod.yml logs --tail 50 worker`; `Expected response code` or `authentication failed`: the `MAIL_*` values from step 10; `failed_jobs`: `docker compose -f docker-compose.prod.yml exec app php artisan queue:failed`, then `queue:retry all` once fixed |
