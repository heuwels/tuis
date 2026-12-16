// The web build can live under a path on the Tuis server. The Dockerfile sets
// TUIS_WEB_BASE_URL=/app. The native apps ignore it.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    baseUrl: process.env.TUIS_WEB_BASE_URL || undefined,
  },
})
