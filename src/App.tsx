import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import {
  defaultLogoLibrary,
  type LibraryLogo,
} from './lib/logoLibrary'
import {
  backgroundFitOptions,
  backgroundOptions,
  buildWallSvg,
  clampCenterPoint,
  computeLogoLayout,
  exportPresets,
  exportScaleOptions,
  filterOptions,
  fontOptions,
  getTitleBounds,
  layoutOptions,
  patternOptions,
  type BackgroundFit,
  type EditorState,
  type LayoutFlow,
  type LogoFilterMode,
  type PatternMode,
  type RatioPoint,
  type SelectedLogo,
} from './lib/wall'

type DragTarget = 'title' | 'logos'

type DragState = {
  target: DragTarget
  startClientX: number
  startClientY: number
  origin: RatioPoint
}

type StatusTone = 'neutral' | 'success' | 'error'

type StatusMessage = {
  text: string
  tone: StatusTone
} | null

let instanceCounter = 0

const makeInstanceId = (prefix: string) => {
  instanceCounter += 1
  return `${prefix}-${instanceCounter}`
}

const createSelectedLogo = (logo: LibraryLogo): SelectedLogo => ({
  id: makeInstanceId(logo.id),
  sourceId: logo.id,
  name: logo.name,
  aspectRatio: logo.aspectRatio,
  dataUrl: logo.dataUrl,
  filter: 'brand',
})

const initialLogos = defaultLogoLibrary
  .slice(0, 8)
  .map((logo) => createSelectedLogo(logo))

const initialState: EditorState = {
  logos: initialLogos,
  activeLogoId: initialLogos[0]?.id ?? null,
  selectedLogoIds: initialLogos[0] ? [initialLogos[0].id] : [],
  title: {
    text: 'Trusted by Engineering Teams at',
    fontId: 'space-grotesk',
    size: 60,
    weight: 700,
    color: '#12151d',
    letterSpacing: 1.2,
    position: { x: 0.5, y: 0.18 },
  },
  layout: {
    flow: 'horizontal',
    rows: 2,
    columns: 4,
    spacingX: 54,
    spacingY: 26,
    logoHeight: 74,
    position: { x: 0.5, y: 0.57 },
  },
  background: {
    mode: 'solid',
    color: '#f5efe3',
    pattern: 'dots',
    patternOpacity: 0.14,
    imageDataUrl: null,
    imageWidth: 0,
    imageHeight: 0,
    fit: 'cover',
    scale: 1,
  },
  exportSettings: {
    width: 2400,
    height: 900,
    format: 'png',
    scale: 1,
  },
}

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })

const measureImage = (src: string) =>
  new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image()

    image.onload = () =>
      resolve({
        width: image.naturalWidth || image.width,
        height: image.naturalHeight || image.height,
      })
    image.onerror = () => reject(new Error('Unable to decode image'))
    image.src = src
  })

const triggerDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

const rasterizeSvg = async (
  svgMarkup: string,
  width: number,
  height: number,
  scale: 1 | 2,
) => {
  const blob = new Blob([svgMarkup], {
    type: 'image/svg+xml;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)

  try {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()

    const canvas = document.createElement('canvas')
    const outputWidth = width * scale
    const outputHeight = height * scale

    canvas.width = outputWidth
    canvas.height = outputHeight

    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error('Canvas export is not available in this browser')
    }

    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.clearRect(0, 0, outputWidth, outputHeight)
    context.drawImage(image, 0, 0, outputWidth, outputHeight)

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    )

    if (!pngBlob) {
      throw new Error('Unable to create PNG file')
    }

    return pngBlob
  } finally {
    URL.revokeObjectURL(url)
  }
}

function Section({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="panel-section">
      <div className="section-head">
        <p className="section-eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  )
}

function SegmentedControl({
  options,
  value,
  onChange,
  disabled,
}: {
  options: Array<{ value: string; label: string }>
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <div className="segmented-control" aria-disabled={disabled}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === value ? 'is-active' : undefined}
          onClick={() => onChange(option.value)}
          disabled={disabled}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  unit,
  disabled,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  unit?: string
  disabled?: boolean
  onChange: (value: number) => void
}) {
  return (
    <label className={`range-field${disabled ? ' is-disabled' : ''}`}>
      <div className="field-label-row">
        <span>{label}</span>
        <strong>
          {value}
          {unit ? ` ${unit}` : ''}
        </strong>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

function App() {
  const [logoLibrary, setLogoLibrary] = useState<LibraryLogo[]>(defaultLogoLibrary)
  const [editorState, setEditorState] = useState<EditorState>(initialState)
  const [statusMessage, setStatusMessage] = useState<StatusMessage>(null)
  const [draggingTarget, setDraggingTarget] = useState<DragTarget | null>(null)
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 })

  const customLogoInputRef = useRef<HTMLInputElement>(null)
  const backgroundImageInputRef = useRef<HTMLInputElement>(null)
  const previewFrameRef = useRef<HTMLDivElement>(null)
  const selectAllLogosRef = useRef<HTMLInputElement>(null)
  const dragRef = useRef<DragState | null>(null)

  const selectedLogoIdSet = useMemo(
    () => new Set(editorState.selectedLogoIds),
    [editorState.selectedLogoIds],
  )
  const selectedLogos = useMemo(
    () => editorState.logos.filter((logo) => selectedLogoIdSet.has(logo.id)),
    [editorState.logos, selectedLogoIdSet],
  )
  const selectedLogoFilter = useMemo(() => {
    if (!selectedLogos.length) {
      return null
    }

    const [firstLogo, ...rest] = selectedLogos

    return rest.every((logo) => logo.filter === firstLogo.filter) ? firstLogo.filter : null
  }, [selectedLogos])
  const allLogosSelected =
    editorState.logos.length > 0 && selectedLogos.length === editorState.logos.length
  const selectedLogoSummary =
    selectedLogos.length === 0
      ? 'No selection'
      : selectedLogos.length === 1
        ? selectedLogos[0].name
        : `${selectedLogos.length} selected`

  const titleBounds = useMemo(() => getTitleBounds(editorState.title), [editorState.title])
  const logoLayout = useMemo(
    () => computeLogoLayout(editorState.logos, editorState.layout),
    [editorState.logos, editorState.layout],
  )

  const safeTitlePosition = useMemo(
    () =>
      clampCenterPoint(
        editorState.title.position,
        { width: titleBounds.width, height: titleBounds.height },
        {
          width: editorState.exportSettings.width,
          height: editorState.exportSettings.height,
        },
      ),
    [editorState.exportSettings.height, editorState.exportSettings.width, editorState.title.position, titleBounds.height, titleBounds.width],
  )

  const safeLogoPosition = useMemo(
    () =>
      clampCenterPoint(
        editorState.layout.position,
        { width: logoLayout.width, height: logoLayout.height },
        {
          width: editorState.exportSettings.width,
          height: editorState.exportSettings.height,
        },
      ),
    [
      editorState.exportSettings.height,
      editorState.exportSettings.width,
      editorState.layout.position,
      logoLayout.height,
      logoLayout.width,
    ],
  )

  useEffect(() => {
    if (!selectAllLogosRef.current) {
      return
    }

    selectAllLogosRef.current.indeterminate =
      selectedLogos.length > 0 && !allLogosSelected
  }, [allLogosSelected, selectedLogos.length])

  const renderState = useMemo<EditorState>(
    () => ({
      ...editorState,
      title: {
        ...editorState.title,
        position: safeTitlePosition,
      },
      layout: {
        ...editorState.layout,
        position: safeLogoPosition,
      },
    }),
    [editorState, safeLogoPosition, safeTitlePosition],
  )

  const svgMarkup = useMemo(() => buildWallSvg(renderState), [renderState])
  const previewUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`,
    [svgMarkup],
  )

  const scaleX =
    previewSize.width > 0
      ? previewSize.width / renderState.exportSettings.width
      : 0
  const scaleY =
    previewSize.height > 0
      ? previewSize.height / renderState.exportSettings.height
      : 0

  const titleOverlay = useMemo(() => {
    const width = titleBounds.width * scaleX
    const height = titleBounds.height * scaleY

    return {
      left: safeTitlePosition.x * previewSize.width - width / 2,
      top: safeTitlePosition.y * previewSize.height - height / 2,
      width,
      height,
    }
  }, [previewSize.height, previewSize.width, safeTitlePosition.x, safeTitlePosition.y, scaleX, scaleY, titleBounds.height, titleBounds.width])

  const logoGroupOverlay = useMemo(() => {
    return {
      left: safeLogoPosition.x * previewSize.width - (logoLayout.width * scaleX) / 2,
      top: safeLogoPosition.y * previewSize.height - (logoLayout.height * scaleY) / 2,
      width: logoLayout.width * scaleX,
      height: logoLayout.height * scaleY,
    }
  }, [
    logoLayout.height,
    logoLayout.width,
    previewSize.height,
    previewSize.width,
    safeLogoPosition.x,
    safeLogoPosition.y,
    scaleX,
    scaleY,
  ])

  useEffect(() => {
    const node = previewFrameRef.current

    if (!node) {
      return
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]

      if (!entry) {
        return
      }

      setPreviewSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      })
    })

    observer.observe(node)

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!statusMessage) {
      return
    }

    const timeout = window.setTimeout(() => setStatusMessage(null), 3200)
    return () => window.clearTimeout(timeout)
  }, [statusMessage])

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current
      const frame = previewFrameRef.current

      if (!drag || !frame) {
        return
      }

      const frameRect = frame.getBoundingClientRect()
      const deltaX = (event.clientX - drag.startClientX) / frameRect.width
      const deltaY = (event.clientY - drag.startClientY) / frameRect.height

      setEditorState((previous) => {
        if (drag.target === 'title') {
          return {
            ...previous,
            title: {
              ...previous.title,
              position: clampCenterPoint(
                { x: drag.origin.x + deltaX, y: drag.origin.y + deltaY },
                { width: titleBounds.width, height: titleBounds.height },
                previous.exportSettings,
              ),
            },
          }
        }

        return {
          ...previous,
          layout: {
            ...previous.layout,
            position: clampCenterPoint(
              { x: drag.origin.x + deltaX, y: drag.origin.y + deltaY },
              { width: logoLayout.width, height: logoLayout.height },
              previous.exportSettings,
            ),
          },
        }
      })
    }

    const handlePointerUp = () => {
      dragRef.current = null
      setDraggingTarget(null)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
    }
  }, [logoLayout.height, logoLayout.width, titleBounds.height, titleBounds.width])

  const beginDrag = (target: DragTarget) => (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault()

    dragRef.current = {
      target,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origin: target === 'title' ? safeTitlePosition : safeLogoPosition,
    }
    setDraggingTarget(target)
  }

  const focusLogoSelection = (logoId: string) => {
    setEditorState((previous) => ({
      ...previous,
      activeLogoId: logoId,
      selectedLogoIds: previous.selectedLogoIds.includes(logoId)
        ? previous.selectedLogoIds
        : [logoId],
    }))
  }

  const toggleLogoSelection = (logoId: string) => {
    setEditorState((previous) => {
      const isSelected = previous.selectedLogoIds.includes(logoId)

      if (isSelected) {
        const nextSelectedLogoIds = previous.selectedLogoIds.filter((id) => id !== logoId)

        return {
          ...previous,
          selectedLogoIds: nextSelectedLogoIds,
          activeLogoId: nextSelectedLogoIds.includes(previous.activeLogoId ?? '')
            ? previous.activeLogoId
            : nextSelectedLogoIds[0] ?? null,
        }
      }

      return {
        ...previous,
        activeLogoId: logoId,
        selectedLogoIds: [...previous.selectedLogoIds, logoId],
      }
    })
  }

  const toggleAllLogoSelection = () => {
    setEditorState((previous) => {
      if (!previous.logos.length) {
        return previous
      }

      const hasEveryLogoSelected = previous.logos.every((logo) =>
        previous.selectedLogoIds.includes(logo.id),
      )
      const nextSelectedLogoIds =
        hasEveryLogoSelected ? [] : previous.logos.map((logo) => logo.id)

      return {
        ...previous,
        selectedLogoIds: nextSelectedLogoIds,
        activeLogoId:
          nextSelectedLogoIds.length === 0
            ? null
            : previous.activeLogoId && nextSelectedLogoIds.includes(previous.activeLogoId)
              ? previous.activeLogoId
              : nextSelectedLogoIds[0] ?? null,
      }
    })
  }

  const addLogoToWall = (logo: LibraryLogo) => {
    setEditorState((previous) => {
      const existing = previous.logos.find((item) => item.sourceId === logo.id)

      if (existing) {
        return {
          ...previous,
          activeLogoId: existing.id,
          selectedLogoIds: [existing.id],
        }
      }

      const nextLogo = createSelectedLogo(logo)

      return {
        ...previous,
        logos: [...previous.logos, nextLogo],
        activeLogoId: nextLogo.id,
        selectedLogoIds: [nextLogo.id],
      }
    })
  }

  const updateSelectedLogoFilter = (filter: LogoFilterMode) => {
    if (!editorState.selectedLogoIds.length) {
      return
    }

    setEditorState((previous) => {
      const selectedIds = new Set(previous.selectedLogoIds)

      return {
        ...previous,
        logos: previous.logos.map((logo) =>
          selectedIds.has(logo.id) ? { ...logo, filter } : logo,
        ),
      }
    })
  }

  const removeLogo = (logoId: string) => {
    setEditorState((previous) => {
      const nextLogos = previous.logos.filter((logo) => logo.id !== logoId)
      const nextSelectedLogoIds = previous.selectedLogoIds.filter((id) => id !== logoId)

      return {
        ...previous,
        logos: nextLogos,
        selectedLogoIds: nextSelectedLogoIds,
        activeLogoId:
          previous.activeLogoId === logoId
            ? nextSelectedLogoIds[0] ?? null
            : previous.activeLogoId,
      }
    })
  }

  const handleCustomLogoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? [])

    if (!files.length) {
      return
    }

    try {
      const uploaded = await Promise.all(
        files.map(async (file) => {
          const dataUrl = await readFileAsDataUrl(file)
          const dimensions = await measureImage(dataUrl)
          const id = makeInstanceId(file.name.replaceAll(/\W+/g, '-').toLowerCase() || 'upload')

          return {
            id,
            name: file.name.replace(/\.[^.]+$/, ''),
            aspectRatio: dimensions.width / dimensions.height,
            dataUrl,
            builtIn: false,
          } satisfies LibraryLogo
        }),
      )

      setLogoLibrary((previous) => [...uploaded, ...previous])
      uploaded.forEach((logo) => addLogoToWall(logo))
      setStatusMessage({
        text: `${uploaded.length} custom ${uploaded.length === 1 ? 'logo' : 'logos'} added.`,
        tone: 'success',
      })
    } catch (error) {
      setStatusMessage({
        text: error instanceof Error ? error.message : 'Unable to add custom logo.',
        tone: 'error',
      })
    } finally {
      event.target.value = ''
    }
  }

  const handleBackgroundUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      const dimensions = await measureImage(dataUrl)

      setEditorState((previous) => ({
        ...previous,
        background: {
          ...previous.background,
          mode: 'image',
          imageDataUrl: dataUrl,
          imageWidth: dimensions.width,
          imageHeight: dimensions.height,
        },
      }))
      setStatusMessage({
        text: 'Background image ready for preview and export.',
        tone: 'success',
      })
    } catch (error) {
      setStatusMessage({
        text:
          error instanceof Error
            ? error.message
            : 'Unable to load the background image.',
        tone: 'error',
      })
    } finally {
      event.target.value = ''
    }
  }

  const downloadAsset = async () => {
    const width = renderState.exportSettings.width
    const height = renderState.exportSettings.height
    const scale = renderState.exportSettings.scale
    const isRasterExport = renderState.exportSettings.format === 'png'
    const outputWidth = isRasterExport ? width * scale : width
    const outputHeight = isRasterExport ? height * scale : height
    const scaleSuffix = isRasterExport && scale > 1 ? `@${scale}x` : ''
    const filename = `trustwall-${width}x${height}${scaleSuffix}.${renderState.exportSettings.format}`

    try {
      setStatusMessage({ text: 'Preparing export…', tone: 'neutral' })
      await document.fonts.ready

      if (renderState.exportSettings.format === 'svg') {
        triggerDownload(
          new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }),
          filename,
        )
      } else {
        const pngBlob = await rasterizeSvg(svgMarkup, width, height, scale)
        triggerDownload(pngBlob, filename)
      }

      setStatusMessage({
        text:
          renderState.exportSettings.format === 'svg'
            ? 'SVG export downloaded.'
            : `PNG @${scale}x export downloaded (${outputWidth}×${outputHeight}).`,
        tone: 'success',
      })
    } catch (error) {
      setStatusMessage({
        text: error instanceof Error ? error.message : 'Export failed.',
        tone: 'error',
      })
    }
  }

  return (
    <div className="app-shell">
      <aside className="control-panel">
        <header className="panel-hero">
          <div>
            <p className="eyebrow">Static Bun App</p>
            <h1>TrustWall Generator</h1>
          </div>
          <p className="hero-copy">
            Build trust-logo walls with drag positioning, background styling,
            per-logo monochrome filters, and one-click SVG or PNG export.
          </p>
        </header>

        <Section eyebrow="Logos" title="Library & Filters">
          <div className="section-actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() => customLogoInputRef.current?.click()}
            >
              Upload custom logo
            </button>
            <input
              ref={customLogoInputRef}
              type="file"
              className="hidden-input"
              accept="image/*,.svg"
              multiple
              onChange={handleCustomLogoUpload}
            />
          </div>

          <div className="logo-library-grid">
            {logoLibrary.map((logo) => {
              const isSelected = editorState.logos.some(
                (item) => item.sourceId === logo.id,
              )

                return (
                  <button
                    key={logo.id}
                    type="button"
                    className={`logo-library-card${isSelected ? ' is-selected' : ''}`}
                    onClick={() => addLogoToWall(logo)}
                  >
                  <div className="logo-swatch logo-swatch--library">
                    <span className="logo-swatch-frame">
                      <img src={logo.dataUrl} alt={logo.name} />
                    </span>
                  </div>
                  <span>{logo.name}</span>
                </button>
              )
            })}
          </div>

          <div className="subsection">
            <div className="field-label-row">
              <span>Apply filter to selected</span>
              <strong>{selectedLogoSummary}</strong>
            </div>
            <SegmentedControl
              options={filterOptions}
              value={selectedLogoFilter ?? '__mixed__'}
              onChange={(value) => updateSelectedLogoFilter(value as LogoFilterMode)}
              disabled={selectedLogos.length === 0}
            />
          </div>

          <div className="subsection">
            <div className="field-label-row">
              <span>Current logos</span>
              <strong>{editorState.logos.length}</strong>
            </div>
            <label className="selection-toggle-row">
              <span className="selection-toggle-main">
                <input
                  ref={selectAllLogosRef}
                  type="checkbox"
                  checked={allLogosSelected}
                  onChange={toggleAllLogoSelection}
                  disabled={editorState.logos.length === 0}
                />
                <span>Select all</span>
              </span>
              <strong>{selectedLogos.length} selected</strong>
            </label>
            <ul className="selected-logo-list">
              {editorState.logos.map((logo) => (
                <li
                  key={logo.id}
                  className={[
                    selectedLogoIdSet.has(logo.id) ? 'is-selected' : '',
                    logo.id === editorState.activeLogoId ? 'is-active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <label className="selected-logo-check">
                    <input
                      type="checkbox"
                      checked={selectedLogoIdSet.has(logo.id)}
                      onChange={() => toggleLogoSelection(logo.id)}
                      aria-label={`Select ${logo.name}`}
                    />
                  </label>
                  <button
                    type="button"
                    className="selected-logo-main"
                    onClick={() => focusLogoSelection(logo.id)}
                  >
                    <div className="logo-swatch logo-swatch--small">
                      <span className="logo-swatch-frame">
                        <img src={logo.dataUrl} alt="" />
                      </span>
                    </div>
                    <span>
                      {logo.name}
                      <small>{filterOptions.find((item) => item.value === logo.filter)?.label}</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="selected-logo-remove"
                    onClick={() => removeLogo(logo.id)}
                    aria-label={`Remove ${logo.name}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Section>

        <Section eyebrow="Title" title="Text Overlay">
          <label className="field-stack">
            <span>Title content</span>
            <textarea
              rows={3}
              value={editorState.title.text}
              onChange={(event) =>
                setEditorState((previous) => ({
                  ...previous,
                  title: {
                    ...previous.title,
                    text: event.target.value,
                  },
                }))
              }
            />
          </label>

          <label className="field-stack">
            <span>Font family</span>
            <select
              value={editorState.title.fontId}
              onChange={(event) =>
                setEditorState((previous) => ({
                  ...previous,
                  title: {
                    ...previous.title,
                    fontId: event.target.value,
                  },
                }))
              }
            >
              {fontOptions.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </select>
          </label>

          <SegmentedControl
            options={[
              { value: '500', label: 'Medium' },
              { value: '700', label: 'Bold' },
              { value: '800', label: 'Extra' },
            ]}
            value={String(editorState.title.weight)}
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                title: {
                  ...previous.title,
                  weight: Number(value) as EditorState['title']['weight'],
                },
              }))
            }
          />

          <RangeField
            label="Text size"
            value={editorState.title.size}
            min={20}
            max={140}
            step={1}
            unit="px"
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                title: {
                  ...previous.title,
                  size: value,
                },
              }))
            }
          />

          <RangeField
            label="Letter spacing"
            value={editorState.title.letterSpacing}
            min={0}
            max={4}
            step={0.1}
            unit="px"
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                title: {
                  ...previous.title,
                  letterSpacing: value,
                },
              }))
            }
          />

          <label className="field-stack">
            <span>Text color</span>
            <div className="color-input-row">
              <input
                type="color"
                value={editorState.title.color}
                onChange={(event) =>
                  setEditorState((previous) => ({
                    ...previous,
                    title: {
                      ...previous.title,
                      color: event.target.value,
                    },
                  }))
                }
              />
              <input
                type="text"
                value={editorState.title.color}
                onChange={(event) =>
                  setEditorState((previous) => ({
                    ...previous,
                    title: {
                      ...previous.title,
                      color: event.target.value,
                    },
                  }))
                }
              />
            </div>
          </label>
        </Section>

        <Section eyebrow="Background" title="Canvas Surface">
          <SegmentedControl
            options={backgroundOptions}
            value={editorState.background.mode}
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                background: {
                  ...previous.background,
                  mode: value as EditorState['background']['mode'],
                },
              }))
            }
          />

          <label className="field-stack">
            <span>Base color</span>
            <div className="color-input-row">
              <input
                type="color"
                value={editorState.background.color}
                onChange={(event) =>
                  setEditorState((previous) => ({
                    ...previous,
                    background: {
                      ...previous.background,
                      color: event.target.value,
                    },
                  }))
                }
              />
              <input
                type="text"
                value={editorState.background.color}
                onChange={(event) =>
                  setEditorState((previous) => ({
                    ...previous,
                    background: {
                      ...previous.background,
                      color: event.target.value,
                    },
                  }))
                }
              />
            </div>
          </label>

          <div className="field-stack">
            <span>Pattern overlay</span>
            <SegmentedControl
              options={patternOptions}
              value={editorState.background.pattern}
              onChange={(value) =>
                setEditorState((previous) => ({
                  ...previous,
                  background: {
                    ...previous.background,
                    pattern: value as PatternMode,
                  },
                }))
              }
            />
          </div>

          <RangeField
            label="Pattern opacity"
            value={Number(editorState.background.patternOpacity.toFixed(2))}
            min={0}
            max={0.5}
            step={0.01}
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                background: {
                  ...previous.background,
                  patternOpacity: value,
                },
              }))
            }
          />

          <div className="section-actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() => backgroundImageInputRef.current?.click()}
            >
              {editorState.background.imageDataUrl ? 'Replace background image' : 'Upload background image'}
            </button>
            <input
              ref={backgroundImageInputRef}
              type="file"
              className="hidden-input"
              accept="image/*,.svg"
              onChange={handleBackgroundUpload}
            />
          </div>

          <SegmentedControl
            options={backgroundFitOptions}
            value={editorState.background.fit}
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                background: {
                  ...previous.background,
                  fit: value as BackgroundFit,
                },
              }))
            }
            disabled={!editorState.background.imageDataUrl}
          />

          <RangeField
            label="Image scale"
            value={Number(editorState.background.scale.toFixed(2))}
            min={0.5}
            max={2}
            step={0.05}
            disabled={!editorState.background.imageDataUrl}
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                background: {
                  ...previous.background,
                  scale: value,
                },
              }))
            }
          />
        </Section>

        <Section eyebrow="Layout" title="Logo Arrangement">
          <SegmentedControl
            options={layoutOptions}
            value={editorState.layout.flow}
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                layout: {
                  ...previous.layout,
                  flow: value as LayoutFlow,
                },
              }))
            }
          />

          {editorState.layout.flow === 'horizontal' ? (
            <RangeField
              label="Rows"
              value={editorState.layout.rows}
              min={1}
              max={Math.max(1, editorState.logos.length)}
              step={1}
              onChange={(value) =>
                setEditorState((previous) => ({
                  ...previous,
                  layout: {
                    ...previous.layout,
                    rows: value,
                  },
                }))
              }
            />
          ) : (
            <RangeField
              label="Columns"
              value={editorState.layout.columns}
              min={1}
              max={Math.max(1, editorState.logos.length)}
              step={1}
              onChange={(value) =>
                setEditorState((previous) => ({
                  ...previous,
                  layout: {
                    ...previous.layout,
                    columns: value,
                  },
                }))
              }
            />
          )}

          <RangeField
            label="Logo size"
            value={editorState.layout.logoHeight}
            min={34}
            max={160}
            step={1}
            unit="px"
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                layout: {
                  ...previous.layout,
                  logoHeight: value,
                },
              }))
            }
          />

          <RangeField
            label="Horizontal spacing"
            value={editorState.layout.spacingX}
            min={0}
            max={180}
            step={1}
            unit="px"
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                layout: {
                  ...previous.layout,
                  spacingX: value,
                },
              }))
            }
          />

          <RangeField
            label="Vertical spacing"
            value={editorState.layout.spacingY}
            min={0}
            max={120}
            step={1}
            unit="px"
            onChange={(value) =>
              setEditorState((previous) => ({
                ...previous,
                layout: {
                  ...previous.layout,
                  spacingY: value,
                },
              }))
            }
          />
        </Section>
      </aside>

      <main className="workspace">
        <div className="workspace-bar">
          <div>
            <p className="eyebrow">Live Canvas</p>
            <h2>Drag the title or the logo block directly on the preview.</h2>
          </div>
          <div className="workspace-actions">
            {exportPresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={
                  preset.width === editorState.exportSettings.width &&
                  preset.height === editorState.exportSettings.height
                    ? 'preset-chip is-active'
                    : 'preset-chip'
                }
                onClick={() =>
                  setEditorState((previous) => ({
                    ...previous,
                    exportSettings: {
                      ...previous.exportSettings,
                      width: preset.width,
                      height: preset.height,
                    },
                  }))
                }
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <section className="canvas-card">
          <div
            className={`preview-frame${renderState.background.mode === 'transparent' ? ' is-transparent' : ''}`}
            ref={previewFrameRef}
            style={{
              aspectRatio: `${renderState.exportSettings.width} / ${renderState.exportSettings.height}`,
            }}
          >
            <img
              className="preview-image"
              src={previewUrl}
              alt="Generated trust wall preview"
              draggable={false}
            />

            {editorState.logos.length === 0 ? (
              <div className="empty-canvas-callout">
                Add logos from the library or upload your own files.
              </div>
            ) : null}

            <div className="canvas-overlays">
              {logoLayout.items.map((logo) => {
                const left = logoGroupOverlay.left + logo.x * scaleX
                const top = logoGroupOverlay.top + logo.y * scaleY
                const width = logo.width * scaleX
                const height = logo.height * scaleY

                return (
                  <button
                    key={logo.id}
                    type="button"
                    className={[
                      'logo-hitbox',
                      selectedLogoIdSet.has(logo.id) ? 'is-selected' : '',
                      logo.id === editorState.activeLogoId ? 'is-active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ left, top, width, height }}
                    onClick={() => focusLogoSelection(logo.id)}
                    aria-label={`Select ${logo.name}`}
                  />
                )
              })}

              <div
                className={`drag-outline${draggingTarget === 'title' ? ' is-dragging' : ''}`}
                style={titleOverlay}
              />
              <button
                type="button"
                className={`drag-handle${draggingTarget === 'title' ? ' is-dragging' : ''}`}
                style={{
                  left: titleOverlay.left + titleOverlay.width - 15,
                  top: Math.max(10, titleOverlay.top - 15),
                }}
                aria-label="Move title"
                title="Move title"
                onPointerDown={beginDrag('title')}
              >
                <span aria-hidden="true">☩</span>
              </button>

              {editorState.logos.length > 0 ? (
                <>
                  <div
                    className={`drag-outline${draggingTarget === 'logos' ? ' is-dragging' : ''}`}
                    style={logoGroupOverlay}
                  />
                  <button
                    type="button"
                    className={`drag-handle${draggingTarget === 'logos' ? ' is-dragging' : ''}`}
                    style={{
                      left: logoGroupOverlay.left + logoGroupOverlay.width - 15,
                      top: Math.max(10, logoGroupOverlay.top - 15),
                    }}
                    aria-label="Move logos"
                    title="Move logos"
                    onPointerDown={beginDrag('logos')}
                  >
                    <span aria-hidden="true">☩</span>
                  </button>
                </>
              ) : null}
            </div>
          </div>

          <div className="canvas-footer">
            <div className="export-fields">
              <label className="mini-field">
                <span>Width</span>
                <input
                  type="number"
                  min={320}
                  max={6000}
                  value={editorState.exportSettings.width}
                  onChange={(event) =>
                    setEditorState((previous) => ({
                      ...previous,
                      exportSettings: {
                        ...previous.exportSettings,
                        width: Number(event.target.value) || previous.exportSettings.width,
                      },
                    }))
                  }
                />
              </label>
              <label className="mini-field">
                <span>Height</span>
                <input
                  type="number"
                  min={240}
                  max={4000}
                  value={editorState.exportSettings.height}
                  onChange={(event) =>
                    setEditorState((previous) => ({
                      ...previous,
                      exportSettings: {
                        ...previous.exportSettings,
                        height: Number(event.target.value) || previous.exportSettings.height,
                      },
                    }))
                  }
                />
              </label>
              <label className="mini-field">
                <span>Format</span>
                <select
                  value={editorState.exportSettings.format}
                  onChange={(event) =>
                    setEditorState((previous) => ({
                      ...previous,
                      exportSettings: {
                        ...previous.exportSettings,
                        format: event.target.value as EditorState['exportSettings']['format'],
                      },
                    }))
                  }
                >
                  <option value="png">PNG</option>
                  <option value="svg">SVG</option>
                </select>
              </label>
              <label className="mini-field">
                <span>Resolution</span>
                <select
                  value={editorState.exportSettings.scale}
                  disabled={editorState.exportSettings.format === 'svg'}
                  onChange={(event) =>
                    setEditorState((previous) => ({
                      ...previous,
                      exportSettings: {
                        ...previous.exportSettings,
                        scale: Number(event.target.value) as EditorState['exportSettings']['scale'],
                      },
                    }))
                  }
                >
                  {exportScaleOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="footer-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() =>
                  setEditorState((previous) => ({
                    ...previous,
                    title: {
                      ...previous.title,
                      position: initialState.title.position,
                    },
                    layout: {
                      ...previous.layout,
                      position: initialState.layout.position,
                    },
                  }))
                }
              >
                Reset positions
              </button>
              <button type="button" className="primary-button" onClick={downloadAsset}>
                Download asset
              </button>
            </div>
          </div>
        </section>

        <section className="insights-row">
          <article className="insight-card">
            <p className="eyebrow">Preview</p>
            <h3>
              {renderState.exportSettings.width} × {renderState.exportSettings.height}px
            </h3>
            <p>
              {editorState.layout.flow === 'horizontal'
                ? `${editorState.layout.rows} row layout`
                : `${editorState.layout.columns} column layout`}
              {' · '}
              {editorState.logos.length} logo{editorState.logos.length === 1 ? '' : 's'}
            </p>
          </article>

          <article className="insight-card">
            <p className="eyebrow">Selection</p>
            <h3>{selectedLogoSummary}</h3>
            <p>
              {selectedLogos.length === 0
                ? 'Use the checkboxes or canvas to build a selection before styling it.'
                : selectedLogoFilter
                  ? `Shared filter: ${filterOptions.find((item) => item.value === selectedLogoFilter)?.label}`
                  : 'Mixed filters across the current selection.'}
            </p>
          </article>

          <article className={`insight-card status-card${statusMessage ? ` is-${statusMessage.tone}` : ''}`}>
            <p className="eyebrow">Export status</p>
            <h3>{statusMessage?.text ?? 'Ready'}</h3>
            <p>
              {renderState.exportSettings.format === 'svg'
                ? 'SVG exports stay editable and scale cleanly on retina displays.'
                : `PNG downloads rasterize from the live SVG preview at ${renderState.exportSettings.scale}x resolution.`}
            </p>
          </article>
        </section>
      </main>
    </div>
  )
}

export default App
