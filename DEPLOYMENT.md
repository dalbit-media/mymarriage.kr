# Production deployment

Pushes to `master` trigger the production deployment workflow. To enable it:

1. Install a dedicated GitHub Actions self-hosted **Linux** runner on the production server, register it to this repository, and give it the label `mymarriage-production`. Restrict access to the runner and to pushes to `master`.
2. Set the repository Actions variable `PRODUCTION_DEPLOY_PATH` to the absolute path of the existing production Git checkout. It must be on `master`, have `origin` pointing to this repository, and have working Git credentials.
3. Run the runner with access to the checkout, Node.js, npm, and the same PM2 environment that manages the existing `mymarriage.kr` process. Install the project's dependencies in that checkout beforehand.
4. Commit and push the workflow to `master`. Check the Actions run to confirm the sync, build, and restart succeed.

The workflow fast-forwards to the latest `origin/master`, runs `npm run build`, and then `pm2 restart mymarriage.kr`. Deployments are serialized; a dirty tracked checkout, wrong branch, non-fast-forward update, failed build, or failed restart stops the job. It never resets or cleans the checkout. Ignored files such as environment files and the SQLite database are left untouched.

Dependency installation is not automatic. Install changed dependencies on the server before deploying commits that require them. Building in the live checkout can briefly affect a running Next.js server.
