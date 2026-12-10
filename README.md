# #CuriousCoffee

![project logo](readme-images/curious-coffee.png)

[Source code for the Curious Coffee initiative](https://github.com/companieshouse/innovation-curious-coffee.git)

## Table of content

- [#CuriousCoffee](#curiouscoffee)
  - [Table of content](#table-of-content)
  - [Introduction](#introduction)
  - [Prerequisites](#prerequisites)
  - [Database](#database)
  - [Notify](#notify)
  - [Config](#config)
  - [Deploy](#deploy)
  - [Deploy with Docker](#deploy-with-docker)
  - [Development testing with Docker](#development-testing-with-docker)
  - [Use within Companies House](#use-within-companies-house)

## Introduction

CuriousCoffee is a initiative designed to break down silos within an organisation and match participants with people from different departments. Participants can register on the site and the system will ad-hoc match participants, as well as email them to inform them they've been matched and with who. It's then up to the matched participants to decide what to do next.

It is written in TypeScript, and by default uses MongoDB as it's data store and AWS-SES as it's notifier.

## Prerequisites

You will need the following:

- [NPM](https://www.npmjs.com/)
- [Node.js](https://nodejs.org/en/)
- [TypeScript](https://www.typescriptlang.org/)
- [MongoDB](https://www.mongodb.com/) (See below for more details)
- [AWS-SES](https://aws.amazon.com/ses/) (See below for more details)

## Database

By default, Curious Coffee uses MongoDB via [MongooseJS](https://mongoosejs.com/). An attempt has been made to make this as generic as possible (see the `src/database` module), but the models themselves need to be bound in a certain way via Mongoose. This makes it a bit harder to swap out, but the models aren't complicated so it shouldn't be much work.

## Notify

By default, Curious Coffee notifies participants three times - during registration, when they have verified, and when they have been matched. The default implementation of this uses AWS-SES (see the `src/notify` module). This can be swapped out for another provider easily enough as the notify module has been built so that the user simply needs to configure the from, to, subject and body of the email before calling `notify(params)`. This can also be extended to use other types of notifications by adding an interface for the new type of communication (for example, `SMS`) and then adding an object of that interface to the `Params` interface.

## Config

Config is stored in the `env_vars` folder (in root) and needs to be sourced to run properly. Change the env vars to match whatever settings you need.

The config can then be used as follows:

```javascript
//import the config module
import config from './config';

//access it as a normal object
const port = config.app.port;

//start the listener
app.listen(port, () => {
    console.log('Listening on port ' + port);
});
```

The environment variables needed are below.

| Item | Type | Description | Example |
| ---- | ---- | ---- | ----|
| APP_PORT | Integer | The port that the application is run on | `3000` |
| DB_URL_SERVER | String | MongoDB server location | `"mongodb://localhost:"` |
| DB_URL_PORT | Integer | MongoDB port | `27017` |
| DB_NAME | String | MongoDB db name | `"curious_coffee"` |
| ADMIN_PASSWORD | String | Password for that admin site | `"test"` |
| VERIFY_SIGNATURE | String | Signature to be appended to email before being Base64 encoded to generate unique verify link | `"test"` |
| VERIFY_URL | String | Full public verification URL prefix, including `/curiouscoffee/verify/` and its trailing slash; the token is appended to it | `"http://localhost:3000/curiouscoffee/verify/"` |
| NODE_ENV | string | Used to determine what environment is being run (dev, test, prod, etc) | `"dev"` |
| AWS_REGION | string | Used to determine which AWS region to use | `"eu-west-1"` |


## Running with the "feature/curious-coffee-do-not-merge" branch of docker-chs-development

With the Curious Coffee Long term docker-chs-development branch (feature/curious-coffee-do-not-merge) installed. Run the following commands to enable the Curious Coffee module and start it up.

``` bash
chs-dev modules enable innovation-curious-coffee
# if you are making changes locally
chs-dev development enable curious-coffee
# then run
chs-dev up
```

In Browser, go to [http://chs.local/curiouscoffee](http://chs.local/curiouscoffee)

### Application URL prefix

All pages, form submissions, redirects, static assets and browser data requests
are served under the fixed `/curiouscoffee` prefix. The application does not
serve equivalent routes at the host root. For direct local access, use
`http://localhost:3000/curiouscoffee/` (adjust the port to match `APP_PORT`).

In docker-chs-development, set `VERIFY_URL` to
`http://chs.local/curiouscoffee/verify/`. Keep the trailing slash because the
application appends the verification token directly to this value.

The docker-chs-development compose file
`services/modules/innovation-curious-coffee/innovation-curious-coffee.docker-compose.yaml`
must also be updated separately: change its healthcheck URL path from `/verify/`
to `/curiouscoffee/`, keeping its existing container host and port. The homepage
requires MongoDB to be responsive. `/verify/` without a token is not a health
endpoint. This repository does not change that compose file.

For AWS deployments, forward `/curiouscoffee` and all its subpaths to the
application **without stripping the prefix**, including static assets. Set
`VERIFY_URL` to `https://<public-host>/curiouscoffee/verify/` and update any
load-balancer or container healthcheck to request `/curiouscoffee/`.

### Build and test

After installing dependencies with `npm ci`, run:

```bash
npm run build
npm test
npm run lint
```

## Use within Companies House

See pages on [Companies House Confluence](https://companieshouse.atlassian.net/wiki/spaces/DEV/pages/778338309/CuriousCoffee)
