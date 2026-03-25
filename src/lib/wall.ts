export type LogoFilterMode = 'brand' | 'grayscale' | 'black' | 'white'

export type LayoutFlow = 'horizontal' | 'vertical'

export type BackgroundMode = 'solid' | 'transparent' | 'image'

export type BackgroundFit = 'cover' | 'contain' | 'tile'

export type PatternMode = 'none' | 'dots' | 'grid' | 'diagonal'

export type RatioPoint = {
  x: number
  y: number
}

export type SelectedLogo = {
  id: string
  sourceId: string
  name: string
  aspectRatio: number
  dataUrl: string
  filter: LogoFilterMode
}

export type TitleSettings = {
  text: string
  fontId: string
  size: number
  weight: 400 | 500 | 600 | 700 | 800
  color: string
  letterSpacing: number
  position: RatioPoint
}

export type LayoutSettings = {
  flow: LayoutFlow
  rows: number
  columns: number
  spacingX: number
  spacingY: number
  logoHeight: number
  position: RatioPoint
}

export type BackgroundSettings = {
  mode: BackgroundMode
  color: string
  pattern: PatternMode
  patternOpacity: number
  imageDataUrl: string | null
  imageWidth: number
  imageHeight: number
  fit: BackgroundFit
  scale: number
}

export type ExportSettings = {
  width: number
  height: number
  format: 'png' | 'svg'
  scale: 1 | 2
}

export type EditorState = {
  logos: SelectedLogo[]
  activeLogoId: string | null
  selectedLogoIds: string[]
  title: TitleSettings
  layout: LayoutSettings
  background: BackgroundSettings
  exportSettings: ExportSettings
}

export type LogoLayoutItem = SelectedLogo & {
  width: number
  height: number
  x: number
  y: number
}

export type LogoLayoutResult = {
  width: number
  height: number
  items: LogoLayoutItem[]
}

export type TextMetrics = {
  lines: string[]
  width: number
  height: number
  lineHeight: number
}

export const fontOptions = [
  {
    id: 'space-grotesk',
    label: 'Space Grotesk',
    family: "'Space Grotesk', 'Segoe UI', sans-serif",
  },
  {
    id: 'ibm-plex-sans',
    label: 'IBM Plex Sans',
    family: "'IBM Plex Sans', 'Segoe UI', sans-serif",
  },
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    family: "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
  },
  {
    id: 'bebas-neue',
    label: 'Bebas Neue',
    family: "'Bebas Neue', 'Arial Narrow', sans-serif",
  },
  {
    id: 'archivo',
    label: 'Archivo',
    family: "'Archivo', 'Segoe UI', sans-serif",
  },
] as const

export const filterOptions: Array<{ value: LogoFilterMode; label: string }> = [
  { value: 'brand', label: 'Brand' },
  { value: 'grayscale', label: 'Grayscale' },
  { value: 'black', label: 'Pure Black' },
  { value: 'white', label: 'Pure White' },
]

export const backgroundOptions: Array<{
  value: BackgroundMode
  label: string
}> = [
  { value: 'solid', label: 'Solid' },
  { value: 'transparent', label: 'Transparent' },
  { value: 'image', label: 'Image' },
]

export const backgroundFitOptions: Array<{
  value: BackgroundFit
  label: string
}> = [
  { value: 'cover', label: 'Cover' },
  { value: 'contain', label: 'Contain' },
  { value: 'tile', label: 'Tile' },
]

export const layoutOptions: Array<{ value: LayoutFlow; label: string }> = [
  { value: 'horizontal', label: 'Horizontal' },
  { value: 'vertical', label: 'Vertical' },
]

export const patternOptions: Array<{ value: PatternMode; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'dots', label: 'Dots' },
  { value: 'grid', label: 'Grid' },
  { value: 'diagonal', label: 'Diagonal' },
]

export const exportPresets = [
  { label: 'Website Hero', width: 1920, height: 480 },
  { label: 'Wide Wall', width: 2400, height: 900 },
  { label: 'Social Card', width: 1200, height: 628 },
] as const

export const exportScaleOptions = [
  { value: 1, label: '1x' },
  { value: 2, label: '2x Retina' },
] as const

const titleMeasureCanvas =
  typeof document !== 'undefined' ? document.createElement('canvas') : null

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

const escapeXml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')

const normalizeLines = (text: string) => {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0)

  return lines.length ? lines : [' ']
}

const getFontFamily = (fontId: string) =>
  fontOptions.find((option) => option.id === fontId)?.family ??
  fontOptions[0].family

const isDarkColor = (color: string) => {
  const normalized = color.replace('#', '')

  if (normalized.length !== 6) {
    return true
  }

  const red = Number.parseInt(normalized.slice(0, 2), 16)
  const green = Number.parseInt(normalized.slice(2, 4), 16)
  const blue = Number.parseInt(normalized.slice(4, 6), 16)
  const luminance = (red * 299 + green * 587 + blue * 114) / 1000

  return luminance < 144
}

const getCssFilter = (mode: LogoFilterMode) => {
  switch (mode) {
    case 'grayscale':
      return 'grayscale(1)'
    case 'black':
      return 'grayscale(1) brightness(0)'
    case 'white':
      return 'grayscale(1) brightness(0) invert(1)'
    case 'brand':
      return 'none'
  }
}

const getPatternMarkup = (
  mode: PatternMode,
  stroke: string,
) => {
  switch (mode) {
    case 'dots':
      return `
        <pattern id="tw-pattern" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="1.35" fill="${stroke}" />
        </pattern>
      `
    case 'grid':
      return `
        <pattern id="tw-pattern" width="36" height="36" patternUnits="userSpaceOnUse">
          <path d="M36 0H0V36" fill="none" stroke="${stroke}" stroke-width="1.2" />
        </pattern>
      `
    case 'diagonal':
      return `
        <pattern id="tw-pattern" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
          <path d="M0 17H34" stroke="${stroke}" stroke-width="1.4" />
        </pattern>
      `
    case 'none':
      return ''
  }
}

const getBackgroundMarkup = (
  background: BackgroundSettings,
  width: number,
  height: number,
) => {
  const defs: string[] = []
  const layers: string[] = []

  if (background.mode === 'solid') {
    layers.push(`<rect width="${width}" height="${height}" fill="${background.color}" />`)
  }

  if (
    background.mode === 'image' &&
    background.imageDataUrl &&
    background.imageWidth > 0 &&
    background.imageHeight > 0
  ) {
    const imageRatio = background.imageWidth / background.imageHeight
    const canvasRatio = width / height

    if (background.fit === 'tile') {
      const tileWidth = clamp(width * 0.18 * background.scale, 96, width)
      const tileHeight = tileWidth / imageRatio

      defs.push(`
        <pattern id="tw-image-tile" width="${tileWidth}" height="${tileHeight}" patternUnits="userSpaceOnUse">
          <image href="${background.imageDataUrl}" width="${tileWidth}" height="${tileHeight}" preserveAspectRatio="xMidYMid slice" />
        </pattern>
      `)
      layers.push(`<rect width="${width}" height="${height}" fill="url(#tw-image-tile)" />`)
    } else {
      const baseScale =
        background.fit === 'cover'
          ? Math.max(width / background.imageWidth, height / background.imageHeight)
          : Math.min(width / background.imageWidth, height / background.imageHeight)

      const scaledWidth = background.imageWidth * baseScale * background.scale
      const scaledHeight = background.imageHeight * baseScale * background.scale
      const x = (width - scaledWidth) / 2
      const y = (height - scaledHeight) / 2
      const preserveAspectRatio =
        background.fit === 'cover' && imageRatio !== canvasRatio
          ? 'xMidYMid slice'
          : 'xMidYMid meet'

      layers.push(`
        <image
          href="${background.imageDataUrl}"
          x="${x}"
          y="${y}"
          width="${scaledWidth}"
          height="${scaledHeight}"
          preserveAspectRatio="${preserveAspectRatio}"
        />
      `)
    }
  }

  if (background.pattern !== 'none') {
    const stroke =
      background.mode === 'solid' && isDarkColor(background.color)
        ? '#ffffff'
        : '#101728'

    defs.push(getPatternMarkup(background.pattern, stroke))
    layers.push(
      `<rect width="${width}" height="${height}" fill="url(#tw-pattern)" opacity="${background.patternOpacity}" />`,
    )
  }

  return {
    defs: defs.filter(Boolean).join(''),
    markup: layers.join(''),
  }
}

export const measureTitle = (title: TitleSettings): TextMetrics => {
  const lines = normalizeLines(title.text)
  const lineHeight = title.size * 1.16
  const letterSpacingWidth = title.letterSpacing

  if (!titleMeasureCanvas) {
    const width =
      Math.max(...lines.map((line) => line.length)) * (title.size * 0.56 + letterSpacingWidth)

    return {
      lines,
      width,
      height: Math.max(lineHeight, lines.length * lineHeight),
      lineHeight,
    }
  }

  const context = titleMeasureCanvas.getContext('2d')

  if (!context) {
    const width =
      Math.max(...lines.map((line) => line.length)) * (title.size * 0.56 + letterSpacingWidth)

    return {
      lines,
      width,
      height: Math.max(lineHeight, lines.length * lineHeight),
      lineHeight,
    }
  }

  context.font = `${title.weight} ${title.size}px ${getFontFamily(title.fontId)}`

  const width = Math.max(
    ...lines.map((line) => {
      const spacing = Math.max(0, line.length - 1) * letterSpacingWidth
      return context.measureText(line || ' ').width + spacing
    }),
  )

  return {
    lines,
    width,
    height: Math.max(lineHeight, lines.length * lineHeight),
    lineHeight,
  }
}

export const getTitleBounds = (title: TitleSettings) => {
  const metrics = measureTitle(title)

  return {
    metrics,
    width: metrics.width + 40,
    height: metrics.height + 28,
  }
}

export const computeLogoLayout = (
  logos: SelectedLogo[],
  layout: LayoutSettings,
): LogoLayoutResult => {
  if (!logos.length) {
    return {
      width: 0,
      height: 0,
      items: [],
    }
  }

  const logoHeight = clamp(layout.logoHeight, 32, 240)
  const safeSpacingX = clamp(layout.spacingX, 0, 280)
  const safeSpacingY = clamp(layout.spacingY, 0, 200)
  const safeAspect = (aspect: number) => clamp(aspect, 0.7, 4.4)

  if (layout.flow === 'horizontal') {
    const rows = clamp(Math.round(layout.rows), 1, logos.length)
    const baseSize = Math.floor(logos.length / rows)
    const remainder = logos.length % rows
    const rowSizes = Array.from({ length: rows }, (_, rowIndex) =>
      baseSize + (rowIndex < remainder ? 1 : 0),
    )
    const rowChunks = rowSizes.map((size, rowIndex) => {
      const start = rowSizes.slice(0, rowIndex).reduce((sum, value) => sum + value, 0)

      return logos.slice(start, start + size)
    })
    const rowWidths = rowChunks.map((row) =>
      row.reduce(
        (accumulator, logo, logoIndex) =>
          accumulator +
          logoHeight * safeAspect(logo.aspectRatio) +
          (logoIndex > 0 ? safeSpacingX : 0),
        0,
      ),
    )
    const width = Math.max(...rowWidths)
    const height = rows * logoHeight + safeSpacingY * Math.max(0, rows - 1)
    const items: LogoLayoutItem[] = []

    rowChunks.forEach((row, rowIndex) => {
      const rowWidth = rowWidths[rowIndex]
      let cursorX = (width - rowWidth) / 2
      const y = rowIndex * (logoHeight + safeSpacingY)

      row.forEach((logo) => {
        const itemWidth = logoHeight * safeAspect(logo.aspectRatio)
        items.push({
          ...logo,
          width: itemWidth,
          height: logoHeight,
          x: cursorX,
          y,
        })
        cursorX += itemWidth + safeSpacingX
      })
    })

    return { width, height, items }
  }

  const columns = clamp(Math.round(layout.columns), 1, logos.length)
  const baseSize = Math.floor(logos.length / columns)
  const remainder = logos.length % columns
  const columnSizes = Array.from({ length: columns }, (_, columnIndex) =>
    baseSize + (columnIndex < remainder ? 1 : 0),
  )
  const columnChunks = columnSizes.map((size, columnIndex) => {
    const start = columnSizes
      .slice(0, columnIndex)
      .reduce((sum, value) => sum + value, 0)

    return logos.slice(start, start + size)
  })
  const columnWidths = columnChunks.map((column) =>
    Math.max(...column.map((logo) => logoHeight * safeAspect(logo.aspectRatio))),
  )
  const columnHeights = columnChunks.map(
    (column) => column.length * logoHeight + Math.max(0, column.length - 1) * safeSpacingY,
  )
  const width =
    columnWidths.reduce(
      (accumulator, current, columnIndex) =>
        accumulator + current + (columnIndex > 0 ? safeSpacingX : 0),
      0,
    ) || 0
  const height = Math.max(...columnHeights)
  const items: LogoLayoutItem[] = []
  let cursorX = 0

  columnChunks.forEach((column, columnIndex) => {
    const columnWidth = columnWidths[columnIndex]
    const columnHeight = columnHeights[columnIndex]
    let cursorY = (height - columnHeight) / 2

    column.forEach((logo) => {
      const itemWidth = logoHeight * safeAspect(logo.aspectRatio)

      items.push({
        ...logo,
        width: itemWidth,
        height: logoHeight,
        x: cursorX + (columnWidth - itemWidth) / 2,
        y: cursorY,
      })

      cursorY += logoHeight + safeSpacingY
    })

    cursorX += columnWidth + safeSpacingX
  })

  return { width, height, items }
}

export const clampCenterPoint = (
  point: RatioPoint,
  box: { width: number; height: number },
  frame: { width: number; height: number },
) => {
  if (box.width === 0 || box.height === 0) {
    return point
  }

  const minX = box.width / (2 * frame.width)
  const maxX = 1 - minX
  const minY = box.height / (2 * frame.height)
  const maxY = 1 - minY

  return {
    x: clamp(point.x, Math.min(minX, maxX), Math.max(minX, maxX)),
    y: clamp(point.y, Math.min(minY, maxY), Math.max(minY, maxY)),
  }
}

export const buildWallSvg = (state: EditorState) => {
  const width = clamp(Math.round(state.exportSettings.width), 320, 6000)
  const height = clamp(Math.round(state.exportSettings.height), 240, 4000)
  const titleBounds = getTitleBounds(state.title)
  const logoLayout = computeLogoLayout(state.logos, state.layout)
  const titlePosition = clampCenterPoint(
    state.title.position,
    { width: titleBounds.width, height: titleBounds.height },
    { width, height },
  )
  const logoPosition = clampCenterPoint(
    state.layout.position,
    { width: logoLayout.width, height: logoLayout.height },
    { width, height },
  )
  const background = getBackgroundMarkup(state.background, width, height)
  const titleCenterX = titlePosition.x * width
  const titleCenterY = titlePosition.y * height
  const titleStartY =
    titleCenterY - titleBounds.metrics.height / 2 + titleBounds.metrics.lineHeight / 2
  const logoOriginX = logoPosition.x * width - logoLayout.width / 2
  const logoOriginY = logoPosition.y * height - logoLayout.height / 2

  const titleMarkup = titleBounds.metrics.lines
    .map((line, index) => {
      const lineCenterY = titleStartY + index * titleBounds.metrics.lineHeight

      return `
        <text
          x="${titleCenterX}"
          y="${lineCenterY}"
          fill="${state.title.color}"
          font-family="${getFontFamily(state.title.fontId)}"
          font-size="${state.title.size}"
          font-weight="${state.title.weight}"
          letter-spacing="${state.title.letterSpacing}"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          ${escapeXml(line)}
        </text>
      `
    })
    .join('')

  const logoMarkup = logoLayout.items
    .map(
      (logo) => `
        <image
          href="${logo.dataUrl}"
          x="${logoOriginX + logo.x}"
          y="${logoOriginY + logo.y}"
          width="${logo.width}"
          height="${logo.height}"
          preserveAspectRatio="xMidYMid meet"
          style="filter: ${getCssFilter(logo.filter)};"
        />
      `,
    )
    .join('')

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none">
      <defs>
        ${background.defs}
      </defs>
      ${background.markup}
      ${titleMarkup}
      ${logoMarkup}
    </svg>
  `.trim()
}
