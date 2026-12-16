// The Tuis server serves the web build at its root. To serve the web build
// under a path instead, set TUIS_WEB_BASE_URL (for example /tuis) when you
// export it. The native apps ignore it.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    baseUrl: process.env.TUIS_WEB_BASE_URL || undefined,
  },
})
