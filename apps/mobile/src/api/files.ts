// Files that belong to a record, for example the manual of an appliance.
//
// GET    <record>/files            200 FileInfo[]
// POST   <record>/files            201 FileInfo. Multipart form data: "file" and "kind". 400 | 413 { error }
// DELETE <record>/files/:id        200 { success } | 404
// GET    <record>/files/:id/link   200 { url }: an address that opens the file for 5 minutes, with no token
//
// <record> is /api/households/:hid/appliances/:id. An older server has no such routes and sends no `files`.
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useConnection } from '@/lib/connection'
import { postFile, type PickedFile } from './uploads'

export const FILE_KINDS = ['manual', 'warranty', 'receipt', 'other'] as const
export type FileKind = (typeof FILE_KINDS)[number]

export interface FileInfo {
  id: number
  kind: string
  name: string
  contentType: string
  size: number
  createdAt: string | null
}

/** Manuals can be large, and a phone can be slow. */
export const FILE_TIMEOUT_MS = 5 * 60_000

/** The changes to the files of one record. `record` is the path of the record, `refresh` is the query to read again. */
export function useFiles(record: string, refresh: QueryKey) {
  const client = useQueryClient()
  const { connection, transport } = useConnection()
  const onSettled = () => client.invalidateQueries({ queryKey: refresh })
  const add = useMutation({
    mutationFn: ({ file, kind }: { file: PickedFile; kind: FileKind }) => postFile<FileInfo>(connection, transport, `${record}/files`, file, { kind }, { timeoutMs: FILE_TIMEOUT_MS }),
    onSettled,
  })
  const remove = useMutation({ mutationFn: (id: number) => transport<{ success: true }>('DELETE', `${record}/files/${id}`), onSettled })
  const link = useMutation({
    mutationFn: async (id: number) => {
      const { url } = await transport<{ url: string }>('GET', `${record}/files/${id}/link`)
      return connection?.mode === 'server' && url.startsWith('/') ? `${connection.server}${url}` : url
    },
  })
  return { add, remove, link }
}
