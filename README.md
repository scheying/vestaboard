# vestaboard

Sends daily weather and birthday reminders to a Vestaboard Note, with a small
web app for writing messages by hand. Runs on Cloudflare Workers and D1.

## Set up a new machine

Needs Node 24 and git.

```sh
git clone -b feat/cloudflare-worker https://github.com/scheying/vestaboard.git
cd vestaboard
npm run setup
npm run dev
```

Open the URL that `npm run dev` prints and log in with the password `dev`.

`npm run setup` installs dependencies, creates `.dev.vars`, prepares a local
database and type-checks. It is safe to run again. The local database starts
empty; the real birthdays and messages are in Cloudflare.

### Certificate errors

Behind a proxy that inspects TLS (such as Zscaler), `npm` and the local weather
preview can fail with certificate or "internal error" messages. On macOS, export
the system certificates and run the commands again in the same shell:

```sh
security find-certificate -a -p /Library/Keychains/System.keychain > ~/system-ca.pem
export NODE_EXTRA_CA_CERTS=~/system-ca.pem
```

Coding agents should start with [AGENTS.md](AGENTS.md).

## Production

Log in once per machine with `npx wrangler login`. Then check the current state:

```sh
npx wrangler deployments list
npx wrangler secret list      # expects APP_PASSWORD and VESTABOARD_KEY
npx wrangler d1 migrations list vestaboard --remote
```

Secrets are stored in Cloudflare, so a new machine does not need them to deploy.
To set or replace one, use `npx wrangler secret put <NAME>`.

| Command | Does |
| --- | --- |
| `npm run deploy` | Deploys the Worker and web app |
| `npm run db:remote` | Applies migrations to the production database |
| `npm run tail` | Streams production logs |
