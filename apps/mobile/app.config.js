// The Tuis server serves the web build at its root. To serve the web build
// under a path instead, set TUIS_WEB_BASE_URL (for example /tuis) when you
// export it. The native apps ignore it.
//
// The web build has the version of the Tuis server. The Docker build sets
// TUIS_VERSION from the git tag. The native apps have their own version for the
// stores, in app.json. Do not set TUIS_VERSION for a native build.
module.exports = ({ config }) => ({
  ...config,
  version: process.env.TUIS_VERSION?.replace(/^v/, '') || config.version,
  experiments: {
    ...config.experiments,
    baseUrl: process.env.TUIS_WEB_BASE_URL || undefined,
  },
})
