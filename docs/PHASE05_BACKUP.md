# NEWSBLOOM BD — Encrypted Database Backup

The daily GitHub Actions backup is intentionally inactive until its two
repository secrets are configured.

Required GitHub Actions secrets:

- `SUPABASE_DB_URL`: PostgreSQL connection URI for the Supabase project.
- `BACKUP_ENCRYPTION_PASSPHRASE`: a long, unique backup encryption passphrase.

The workflow:
1. Runs daily at 02:17 UTC or manually.
2. Creates a PostgreSQL custom-format logical dump.
3. Encrypts it with AES-256-CBC and PBKDF2.
4. Uploads the encrypted file as a GitHub Actions artifact.
5. Retains each artifact for 30 days.

This is a supplementary logical backup, not a replacement for Supabase
managed backups or Point-in-Time Recovery. It does not back up Supabase
Storage objects or guarantee restoration of managed Auth infrastructure.

## Restore

Download the encrypted artifact and checksum file. Verify the checksum:

```bash
sha256sum -c newsbloom.dump.enc.sha256
```

Decrypt locally:

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE \
  -in newsbloom.dump.enc \
  -out newsbloom.dump
```

Restore into a separate recovery project first:

```bash
pg_restore --no-owner --no-acl \
  --dbname "$RECOVERY_DATABASE_URL" newsbloom.dump
```

Do not test restoration against the live production database.

The encryption passphrase must be stored separately from the backup artifact.
Never commit it to Git or paste it into a chat.
