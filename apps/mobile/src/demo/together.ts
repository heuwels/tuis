import { defineArea, NO_ROUTE } from './areas'

// Sample data and routes for the demo. See src/demo/areas.ts.
export const together = defineArea({
  key: 'together',
  seed: () => ({}),
  handle: () => NO_ROUTE,
})
