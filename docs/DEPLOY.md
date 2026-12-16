# Deploying to an Oracle Cloud "Always Free" server

This puts the app on the internet at `https://<your-name>.duckdns.org`, with
automatic HTTPS and nightly encrypted backups. Allow about an hour the first
time. Commands in grey boxes are typed on the server unless it says "on your Mac".

What you need: an Oracle Cloud account (a card is needed for identity checks;
the free tier is not charged), a free DuckDNS account, and a password manager.

---

## 1. Create the server

1. Sign up at <https://www.oracle.com/cloud/free/>. **Your "home region" can't be
   changed later** — pick one close to Pakistan (e.g. UAE East (Dubai) or
   Saudi Arabia West (Jeddah)).
2. **Upgrade the account to "Pay As You Go"** (Billing → Upgrade). You still pay
   nothing while you stay inside the Always Free limits, but Oracle **reclaims
   idle Always Free servers** — and a small clinic app is "idle" by their
   definition. Upgrading may lower that risk and often helps with "Out of
   capacity" errors, but Oracle's documentation doesn't promise either, so keep
   the off-site backups working. **Before upgrading**, set a $1 budget alert
   (Billing → Budgets); it warns you but does not stop charges. The upgrade may
   place a temporary hold on your card.
3. On your Mac, make an SSH key if you don't have one:
   ```sh
   ssh-keygen -t ed25519 -C clinic-server     # on your Mac; press Enter for defaults
   cat ~/.ssh/id_ed25519.pub                  # copy this line
   ```
4. Compute → Instances → **Create instance**:
   - Image: **Canonical Ubuntu 24.04**
   - Shape: **Ampere → VM.Standard.A1.Flex**, at most 2 OCPU and
     12 GB memory (the free limit; 1 OCPU / 6 GB should also do)
   - Networking: select an existing network and its **public subnet**, and turn on
     "Automatically assign public IPv4 address". If that switch is greyed out,
     first create the network with Networking → Virtual cloud networks → **VCN
     Wizard → Create VCN with Internet Connectivity**, then select it here.
   - SSH keys: paste the line from step 3
   - Boot volume: 50 GB is plenty

   If it says *Out of capacity*, try again later, or upgrade to Pay As You Go
   (step 2). Regions with several availability domains also let you try another.
5. **Make the IP permanent**: Networking → IP Management → Reserved public IPs
   → Reserve, then attach it to the server's VNIC (instance → Attached VNICs →
   IPv4 addresses → edit → Reserved public IP). Note the IP address.

## 2. Open ports 80 and 443

Both of these are needed (Oracle blocks traffic in two places):

1. **In Oracle**: instance → Subnet → Default security list → **Add ingress
   rules**: source `0.0.0.0/0`, TCP, destination port `80`; and again for `443`.
2. **On the server** (Oracle's Ubuntu image has its own firewall rules):
   ```sh
   ssh ubuntu@<server-ip>                   # on your Mac
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
   sudo netfilter-persistent save
   ```

## 3. Get a web address (DuckDNS)

1. Sign in at <https://www.duckdns.org>, add a sub-domain (e.g. `myclinic`).
2. Set its IP to the server's reserved IP and press **update ip**.
3. Your address is now `myclinic.duckdns.org`.

## 4. Install Docker on the server

```sh
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit                                         # log out and back in so the group applies
ssh ubuntu@<server-ip>
docker run --rm hello-world                  # should print "Hello from Docker!"
```

## 5. Make the backup key (on your Mac — not the server)

Backups are encrypted with a **public key** that lives on the server. Only the
matching **private key** can open them, and it must never be stored on the server.

```sh
brew install age                             # on your Mac
age-keygen -o backup-key.txt                 # prints "Public key: age1..."
```

- Save the whole contents of `backup-key.txt` in your password manager
  (and ideally a second safe place). **Without it, backups can't be restored.**
- Copy the `age1...` public key — it goes in `.env` below.
- Then delete the file from your Mac: `rm backup-key.txt`.

## 6. Off-site backup storage (Oracle Object Storage, 10 GB of Standard storage free)

1. Storage → Buckets → **Create bucket** named `clinic-backups` (private,
   Standard tier).
2. Profile (top right) → My profile → **Customer secret keys** → Generate.
   Copy the **access key** and **secret** (the secret is shown once).
3. Note your **namespace** (Profile → Tenancy → Object storage namespace) and
   **region identifier** (e.g. `me-dubai-1`).

These go into an rclone config file on the server in step 7.

## 7. Get the app and fill in the settings

```sh
git clone https://github.com/<you>/physio-clinic-management.git clinic
cd clinic
cp .env.example .env
openssl rand -hex 24                         # use the output as POSTGRES_PASSWORD
nano .env
```

Fill in `.env` (everything stays on the server, never in git):

| Setting | Value |
|---|---|
| `CLINIC_NAME` / `CLINIC_SHORT_NAME` | The clinic's name / a short label for the phone icon |
| `POSTGRES_USER`, `POSTGRES_DB` | `clinic` |
| `POSTGRES_PASSWORD` | the random value from `openssl rand` |
| `DATABASE_URL` | not used on the server — leave as is |
| `CLINIC_DOMAIN` | `myclinic.duckdns.org` |
| `BACKUP_AGE_RECIPIENT` | the `age1...` public key from step 5 |
| `RCLONE_REMOTE` | `oracle:clinic-backups` |
| `SEED_OWNER_NAME` / `SEED_OWNER_USERNAME` | Owner's display name / login name |
| `SEED_ADMIN_NAME` / `SEED_ADMIN_USERNAME` | Admin's display name / login name |

Then the off-site storage credentials (replace the `<...>` parts):

```sh
cat > rclone/rclone.conf <<'CONF'
[oracle]
type = s3
provider = Other
access_key_id = <access key>
secret_access_key = <secret>
region = <region identifier>
endpoint = https://<namespace>.compat.objectstorage.<region identifier>.oraclecloud.com
no_check_bucket = true
CONF
chmod 600 rclone/rclone.conf .env
```

## 8. Start it

```sh
./scripts/deploy.sh
```

This builds everything, sets up the database, and starts the app, the HTTPS web
server and the backup service. The first run takes several minutes.

## 9. Create the two logins

Put a **space at the start** of this line so the passwords aren't saved in the
shell history:

```sh
 docker compose --profile tools run --rm -e SEED_OWNER_PASSWORD='choose-one' -e SEED_ADMIN_PASSWORD='choose-another' tools npx prisma db seed
```

Open `https://myclinic.duckdns.org`, sign in, and create the physios' accounts
under **Staff**.

**Approve the clinic laptop** (physios can only sign in on approved devices):
on the clinic laptop, sign in as the owner or admin → **Staff → Approved
devices** → name it "Clinic laptop" → **Approve this device** → sign out.
Physios can now sign in on that laptop only. The owner and admin can sign in
from anywhere. If the laptop is lost or replaced, press **Revoke** next to it
and approve the new one.

On the owner's phone, open the address and choose "Install app" /
"Add to Home Screen".

## 10. Check backups work — do this once now

```sh
docker compose exec backup /scripts/backup.sh          # make a backup right now
docker compose exec backup cat /backups/last-success.txt
docker compose exec backup rclone ls oracle:clinic-backups
```

You should see a `clinic_....dump.age` file both locally and in the bucket.
After that, a backup runs every night at 2:00 (Pakistan time); the server keeps
the last 14, and Object Storage keeps 30 daily + 12 monthly.

**Practise a restore once** (and whenever you want peace of mind), so you know
it works before you need it — see "Restoring" below.

---

## Updating the app

```sh
cd ~/clinic && git pull && ./scripts/deploy.sh
```

## Restoring from a backup

1. List backups: `docker compose exec backup ls /backups` (or
   `rclone ls oracle:clinic-backups` for older ones).
2. Put the private key from your password manager into a temporary file:
   `nano /tmp/key.txt` (paste), then:
   ```sh
   docker compose stop app
   docker compose run --rm -v /tmp/key.txt:/key.txt:ro backup /scripts/restore.sh clinic_YYYYMMDD_HHMMSS.dump.age
   rm /tmp/key.txt
   ./scripts/deploy.sh        # updates an older backup to the current version and restarts the app
   ```
   The restore first saves a `pre-restore_...` backup of the current data, so
   it can be undone.

## Useful commands

```sh
docker compose ps                       # what's running
docker compose logs -f app              # app logs (Ctrl+C to stop)
docker compose logs caddy               # HTTPS / certificate problems
docker compose exec backup tail /backups/backup.log
```

## Troubleshooting

- **Site doesn't load / certificate error**: ports 80 and 443 must be open in
  *both* places (step 2), and DuckDNS must point at the server's IP. Check
  `docker compose logs caddy`.
- **"Out of capacity" when creating the server**: retry later, try
  another availability domain if the region has one, or upgrade (step 1.2).
- **Server disappeared or stopped after some weeks**: Oracle may have reclaimed
  it as idle (step 1.2). If it can't be started again, create a new one and
  restore the latest backup from Object Storage.
