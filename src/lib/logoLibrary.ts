export type LibraryLogo = {
  id: string
  name: string
  aspectRatio: number
  dataUrl: string
  builtIn: boolean
  sourceTitle?: string
  sourceUrl?: string
}

export {
  downloadedLogoLibrary as defaultLogoLibrary,
  downloadedLogoSources,
} from './logoLibrary.generated'
