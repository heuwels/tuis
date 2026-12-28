import { ApiError, type Transport } from '@/api/http'
import { uploadFile } from '@/api/uploads'
import { vehiclesApi } from '@/api/vehicles'
import type { Connection } from '@/lib/connection'
import { dropPhoto, photoUri } from './photos'
import { sendFills, serverKey } from './queue'

/** Send the fills that wait for this server. It returns how many the server saved. */
export function sendWaitingFills(connection: Connection, transport: Transport): Promise<number> {
  return sendFills({
    server: serverKey(connection),
    upload: async (file) => {
      const uri = photoUri(file)
      return uri ? (await uploadFile(connection, { uri, name: file, type: 'image/jpeg' }, { category: 'fuel' })).key : null
    },
    reachable: () =>
      transport('GET', '/api/info').then(
        () => true,
        (e: unknown) => e instanceof ApiError && e.status > 0,
      ),
    post: (id, body) => vehiclesApi(transport).addFuel(id, body),
    // The demo shows the photo from this device, so it stays.
    drop: (photo) => connection.mode === 'server' && dropPhoto(photo.file),
  })
}
