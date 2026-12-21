// Draws the Play icon and the Play feature graphic from the app icon.
//   npm install --no-save sharp && node store/make-graphics.cjs
const fs = require('fs')
const os = require('os')
const path = require('path')

const root = path.join(__dirname, '..')
const fontConfig = path.join(os.tmpdir(), 'tuis-store-fonts.conf')
fs.writeFileSync(fontConfig, `<?xml version="1.0"?><fontconfig><dir>${path.join(root, 'node_modules/@expo-google-fonts/inter')}</dir><cachedir>${path.join(os.tmpdir(), 'tuis-store-fonts')}</cachedir></fontconfig>`)
process.env.FONTCONFIG_FILE = fontConfig
const sharp = require('sharp')

const GREEN = '#2f5d46'
const out = (p) => path.join(__dirname, p)

async function main() {
  const icon = path.join(root, 'assets/icon.png')
  // Google rounds the corners of the icon.
  await sharp(icon).resize(512, 512).flatten({ background: GREEN }).png().toFile(out('play-icon.png'))

  // The house of the icon with no background: the middle of the picture on the same green.
  const house = await sharp(icon).extract({ left: 212, top: 288, width: 600, height: 490 }).resize({ width: 330 }).toBuffer()
  const back = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500">
<rect width="1024" height="500" fill="${GREEN}"/>
<text x="470" y="225" font-family="Inter" font-weight="800" font-size="104" fill="#ffffff">Tuis</text>
<text x="474" y="292" font-family="Inter" font-weight="500" font-size="34" fill="#dfece4">Your home, in one place.</text>
<text x="474" y="342" font-family="Inter" font-size="23" fill="#dfece4">Chores, meals and shopping, on your server.</text>
</svg>`)
  await sharp(back).composite([{ input: house, left: 85, top: 112 }]).flatten({ background: GREEN }).png().toFile(out('feature-graphic.png'))
  console.log('graphics written')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
