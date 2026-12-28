import { File } from 'expo-file-system'

/** The data of a file on this device. */
export const fileBytes = (uri: string): Promise<Uint8Array> => new File(uri).bytes()
