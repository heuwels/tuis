/** Open a contact file in the browser. A phone offers to add the contacts, and a computer saves the file. See contactFile.native.ts. */
export async function openContactFile(url: string, name: string): Promise<void> {
  if (!url.startsWith('data:')) {
    window.location.assign(url)
    return
  }
  // The demo has no server, so the file is in the address. A browser does not open such an address as a page.
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
}
