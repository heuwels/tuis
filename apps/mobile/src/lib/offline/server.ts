import type { Connection } from '@/lib/connection'

/** The name of the server in the data that this device keeps. */
export const serverKey = (c: Connection): string => (c.mode === 'demo' ? 'demo' : c.server)
