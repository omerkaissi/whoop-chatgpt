# Run the local demo

```sh
npm ci
npm run demo
```

Run these commands from the repository root with Node.js 26. The demo reads a local sample file. You don't need a WHOOP account or a Cloudflare login.

The [January 3 row](../README.md#one-night-two-dates) shows five hours in bed, 83% recovery and 8,500 steps. The January 2 row shows all three values as unavailable.

## On a new computer

Install Git and Node.js 26, then clone the repository and open its folder. If you use `nvm`, run `nvm install` in that folder to use the version in [`.nvmrc`](../.nvmrc).

Use `npm test` for the full test suite. To reinstall dependencies and check formatting, lint, types and tests together, run [`scripts/bootstrap.sh`](../scripts/bootstrap.sh).

For deployment, sign-in and recovery, see the [runbook](RUNBOOK.md).
