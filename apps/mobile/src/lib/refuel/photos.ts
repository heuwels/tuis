// The web has no photo step. It cannot read text in a photo, and it cannot
// keep a photo until the server answers. See photos.native.ts.
export const photosSupported = false

export const readText = async (_uri: string): Promise<string[]> => []
export const keepPhoto = async (uri: string): Promise<string> => uri
export const photoUri = (file: string): string | null => file
export const dropPhoto = (_file: string): void => {}
export const takeQuickAction = (): string | null => null
export const onQuickAction = (_listener: () => void): (() => void) => () => {}
