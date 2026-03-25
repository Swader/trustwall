import { constants } from 'node:fs'
import { access, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

type LogoSpec = {
  id: string
  name: string
  fileTitle: string
}

type WikimediaPage = {
  title?: string
  missing?: boolean
  imageinfo?: Array<{
    thumburl?: string
    thumbwidth?: number
    thumbheight?: number
    descriptionurl?: string
  }>
}

const userAgent = 'TrustWallGenerator/1.0 (local asset fetch for static demo)'
const thumbWidth = 480
const maxAttempts = 6

const logoSpecs: LogoSpec[] = [
  { id: 'apple-dark-grey', name: 'Apple', fileTitle: 'File:Apple logo dark grey.svg' },
  { id: 'microsoft-2012', name: 'Microsoft', fileTitle: 'File:Microsoft logo (2012).svg' },
  { id: 'google-2015', name: 'Google', fileTitle: 'File:Google 2015 logo.svg' },
  { id: 'amazon', name: 'Amazon', fileTitle: 'File:Amazon logo.svg' },
  { id: 'netflix', name: 'Netflix', fileTitle: 'File:Netflix logo.svg' },
  { id: 'spotify-wordmark', name: 'Spotify Wordmark', fileTitle: 'File:Black Spotify logo with text.svg' },
  { id: 'github-2013', name: 'GitHub', fileTitle: 'File:GitHub logo 2013.svg' },
  { id: 'slack-technologies', name: 'Slack', fileTitle: 'File:Slack Technologies Logo.svg' },
  { id: 'stripe-2016', name: 'Stripe', fileTitle: 'File:Stripe Logo, revised 2016.svg' },
  { id: 'adobe-2017', name: 'Adobe', fileTitle: 'File:Adobe logo and wordmark (2017).svg' },
  { id: 'airbnb-wordmark', name: 'Airbnb', fileTitle: 'File:Airbnb Logo.svg' },
  { id: 'atlassian', name: 'Atlassian', fileTitle: 'File:Atlassian-logo.svg' },
  { id: 'cloudflare-textlogo', name: 'Cloudflare', fileTitle: 'File:Cloudflare textlogo.svg' },
  { id: 'dropbox-2017', name: 'Dropbox', fileTitle: 'File:Dropbox logo 2017.svg' },
  { id: 'figma', name: 'Figma', fileTitle: 'File:Figma-logo.svg' },
  { id: 'linkedin-2013', name: 'LinkedIn', fileTitle: 'File:LinkedIn Logo 2013 (2).svg' },
  { id: 'paypal-2014', name: 'PayPal', fileTitle: 'File:PayPal Logo2014.svg' },
  { id: 'reddit', name: 'Reddit', fileTitle: 'File:Reddit logo.svg' },
  { id: 'shopify-2018', name: 'Shopify', fileTitle: 'File:Shopify logo 2018.svg' },
  { id: 'salesforcecom', name: 'Salesforce', fileTitle: 'File:Salesforce.com logo.svg' },
  { id: 'uber-2018', name: 'Uber', fileTitle: 'File:Uber logo 2018.svg' },
  { id: 'zoom-corporation', name: 'Zoom', fileTitle: 'File:Zoom Corporation logo.svg' },
  { id: 'intel-2023', name: 'Intel', fileTitle: 'File:Intel logo 2023.svg' },
  { id: 'nvidia', name: 'NVIDIA', fileTitle: 'File:NVIDIA logo.svg' },
  { id: 'openai-2025-wordmark', name: 'OpenAI Wordmark', fileTitle: 'File:OpenAI logo 2025 (wordmark).svg' },
]

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const logosDir = path.join(repoRoot, 'src', 'assets', 'company-logos')
const generatedModule = path.join(repoRoot, 'src', 'lib', 'logoLibrary.generated.ts')

const fetchWithRetry = async (url: string, label: string) => {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetch(url, {
      headers: { 'User-Agent': userAgent },
    })

    if (response.ok) {
      return response
    }

    if (attempt === maxAttempts || ![429, 502, 503, 504].includes(response.status)) {
      throw new Error(`${label} failed (${response.status}): ${url}`)
    }

    await Bun.sleep(10000 * attempt)
  }

  throw new Error(`${label} failed after retries: ${url}`)
}

const fetchJson = async <T>(url: string) =>
  ((await (await fetchWithRetry(url, 'Metadata request')).json()) as T)

const fetchBuffer = async (url: string) =>
  Buffer.from(await (await fetchWithRetry(url, 'Download')).arrayBuffer())

const toImportName = (id: string) =>
  id.replace(/-([a-z0-9])/g, (_, character: string) => character.toUpperCase())

const main = async () => {
  await mkdir(logosDir, { recursive: true })

  const moduleImports: string[] = []
  const logoEntries: string[] = []
  const sourceEntries: string[] = []

  for (const spec of logoSpecs) {
    const apiUrl = new URL('https://commons.wikimedia.org/w/api.php')
    apiUrl.search = new URLSearchParams({
      action: 'query',
      titles: spec.fileTitle,
      prop: 'imageinfo',
      iiprop: 'url',
      iiurlwidth: String(thumbWidth),
      format: 'json',
      formatversion: '2',
    }).toString()

    const metadata = await fetchJson<{ query?: { pages?: WikimediaPage[] } }>(
      apiUrl.toString(),
    )
    const page = metadata.query?.pages?.[0]

    if (!page || page.missing) {
      throw new Error(`Missing Wikimedia asset: ${spec.fileTitle}`)
    }

    const imageInfo = page.imageinfo?.[0]

    if (
      !imageInfo?.thumburl ||
      !imageInfo.thumbwidth ||
      !imageInfo.thumbheight ||
      !imageInfo.descriptionurl
    ) {
      throw new Error(`Incomplete metadata for ${spec.fileTitle}`)
    }

    const logoPath = path.join(logosDir, `${spec.id}.png`)
    let exists = false

    try {
      await access(logoPath, constants.F_OK)
      exists = true
    } catch {
      exists = false
    }

    if (!exists) {
      const buffer = await fetchBuffer(imageInfo.thumburl)
      await writeFile(logoPath, buffer)
      await Bun.sleep(3000)
    }

    const importName = toImportName(spec.id)
    const importPath = `../assets/company-logos/${spec.id}.png?inline`
    const aspectRatio = (imageInfo.thumbwidth / imageInfo.thumbheight).toFixed(6)

    moduleImports.push(`import ${importName} from '${importPath}'`)
    logoEntries.push(`  {
    id: '${spec.id}',
    name: ${JSON.stringify(spec.name)},
    aspectRatio: ${aspectRatio},
    dataUrl: ${importName},
    builtIn: true,
    sourceTitle: ${JSON.stringify(spec.fileTitle)},
    sourceUrl: ${JSON.stringify(imageInfo.descriptionurl)},
  },`)
    sourceEntries.push(`  {
    id: '${spec.id}',
    name: ${JSON.stringify(spec.name)},
    fileTitle: ${JSON.stringify(spec.fileTitle)},
    descriptionUrl: ${JSON.stringify(imageInfo.descriptionurl)},
    thumbnailUrl: ${JSON.stringify(imageInfo.thumburl)},
  },`)

    console.log(`Downloaded ${spec.name} from ${spec.fileTitle}`)
  }

  const generated = `import type { LibraryLogo } from './logoLibrary'
${moduleImports.join('\n')}

export const downloadedLogoLibrary: LibraryLogo[] = [
${logoEntries.join('\n')}
]

export const downloadedLogoSources = [
${sourceEntries.join('\n')}
] as const
`

  await writeFile(generatedModule, generated)
  console.log(`Wrote ${logoSpecs.length} logos to ${generatedModule}`)
}

await main()
