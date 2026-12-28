/** The data of a file. The web has no files with an address, only blobs. See fileBytes.native.ts. */
export const fileBytes = async (uri: string): Promise<Uint8Array> => new Uint8Array(await (await fetch(uri)).arrayBuffer())
