// Utility to load and structure consulting proposal Markdown files
// Single source of truth: apps/web/src/assets/propuestas/<slug>.md

const proposalModules = import.meta.glob('../assets/propuestas/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/**
 * Parse inline **bold** and *italic* segments safely without v-html.
 */
export function parseInlineSegments(text = '') {
  const segments = []
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*)/g
  let lastIndex = 0
  let match

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), bold: false, italic: false })
    }
    const token = match[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({ text: token.slice(2, -2), bold: true, italic: false })
    } else if (token.startsWith('*') && token.endsWith('*')) {
      segments.push({ text: token.slice(1, -1), bold: false, italic: true })
    }
    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), bold: false, italic: false })
  }

  return segments.length ? segments : [{ text, bold: false, italic: false }]
}

function parseBulletItem(rawLine) {
  const cleaned = rawLine.replace(/^\s*-\s+/, '').trim()
  const keyValMatch = cleaned.match(/^\*\*([^*]+?):\*\*\s*(.*)$/)
  if (keyValMatch) {
    return {
      label: keyValMatch[1].trim(),
      text: keyValMatch[2].trim(),
      segments: parseInlineSegments(keyValMatch[2].trim()),
    }
  }
  return {
    label: null,
    text: cleaned,
    segments: parseInlineSegments(cleaned),
  }
}

function parseTableBlock(tableLines) {
  const splitRow = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())

  const headers = splitRow(tableLines[0] || '')
  const rows = []

  for (let i = 1; i < tableLines.length; i++) {
    const line = tableLines[i].trim()
    if (!line || /^\|?[\s:-]+(\|[\s:-]+)+\|?$/.test(line)) {
      continue
    }
    rows.push(splitRow(line).map((cell) => ({
      raw: cell,
      segments: parseInlineSegments(cell),
    })))
  }

  return {
    type: 'table',
    headers,
    rows,
  }
}

function parseBlocks(lines) {
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i].trim()

    if (!line) {
      i++
      continue
    }

    if (line.startsWith('#### ')) {
      blocks.push({
        type: 'subheading',
        text: line.slice(5).trim(),
      })
      i++
      continue
    }

    if (line.startsWith('|')) {
      const tableLines = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i])
        i++
      }
      blocks.push(parseTableBlock(tableLines))
      continue
    }

    if (line.startsWith('- ')) {
      const items = []
      while (i < lines.length && lines[i].trim().startsWith('- ')) {
        items.push(parseBulletItem(lines[i]))
        i++
      }
      blocks.push({
        type: 'list',
        items,
      })
      continue
    }

    // Paragraph (collect consecutive non-empty plain lines)
    const paraLines = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('- ') &&
      !lines[i].trim().startsWith('|')
    ) {
      paraLines.push(lines[i].trim())
      i++
    }

    const rawPara = paraLines.join(' ')
    const calloutMatch = rawPara.match(/^\*\*([^*]+?):\*\*\s*(.+)$/)

    if (calloutMatch && (calloutMatch[1].startsWith('Incluye') || calloutMatch[1].startsWith('Exclusiones'))) {
      blocks.push({
        type: 'callout',
        label: calloutMatch[1].trim(),
        segments: parseInlineSegments(calloutMatch[2].trim()),
      })
    } else {
      blocks.push({
        type: 'paragraph',
        segments: parseInlineSegments(rawPara),
      })
    }
  }

  return blocks
}

function parseSubsection(rawHeading, contentLines) {
  const phaseMatch = rawHeading.match(/^((?:Fase|Paso)\s+\d+|Servicio adicional)\s*:\s*(.+)$/i)
  const eyebrow = phaseMatch ? phaseMatch[1].trim() : null
  const title = phaseMatch ? phaseMatch[2].trim() : rawHeading.trim()

  const parsedBlocks = parseBlocks(contentLines)
  const specs = []
  const bodyBlocks = []

  // Extract leading key-value bullets (Propósito, Duración, Dinámica...) into clean spec rows
  let consumingLeadingSpecs = true
  for (const block of parsedBlocks) {
    if (
      consumingLeadingSpecs &&
      block.type === 'list' &&
      block.items.every((item) => Boolean(item.label))
    ) {
      specs.push(...block.items)
      consumingLeadingSpecs = false
      continue
    }
    consumingLeadingSpecs = false
    bodyBlocks.push(block)
  }

  return {
    type: 'subsection',
    eyebrow,
    title,
    rawTitle: rawHeading.trim(),
    specs,
    blocks: bodyBlocks,
  }
}

export function parseProposalMarkdown(rawContent, slug) {
  if (!rawContent || typeof rawContent !== 'string') return null

  const normalized = rawContent.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')

  let rawTitle = ''
  let titleEndIndex = 0

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (trimmed.startsWith('# ')) {
      rawTitle = trimmed.slice(2).trim()
      titleEndIndex = i + 1
      break
    }
  }

  const colonIdx = rawTitle.indexOf(':')
  const eyebrow = colonIdx > 0 ? rawTitle.slice(0, colonIdx).trim() : null
  const headline = colonIdx > 0 ? rawTitle.slice(colonIdx + 1).trim() : rawTitle

  // Collect metadata bullets before the first ## section
  const metaLines = []
  let firstSectionIdx = lines.length
  for (let i = titleEndIndex; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (trimmed.startsWith('## ')) {
      firstSectionIdx = i
      break
    }
    if (trimmed.startsWith('- ')) {
      metaLines.push(trimmed)
    }
  }

  const meta = metaLines.map(parseBulletItem)

  // Split remaining lines into ## sections
  const sections = []
  let currentSectionTitle = null
  let currentSectionLines = []

  const flushSection = () => {
    if (!currentSectionTitle) return

    const numMatch = currentSectionTitle.match(/^(\d+)\.\s*(.+)$/)
    const indexLabel = numMatch ? numMatch[1].padStart(2, '0') : null
    const cleanTitle = numMatch ? numMatch[2].trim() : currentSectionTitle

    // Split section lines into pre-subsection blocks and ### subsections
    const sectionBlocks = []
    let buffer = []
    let activeSubTitle = null

    const flushBuffer = () => {
      if (activeSubTitle !== null) {
        sectionBlocks.push(parseSubsection(activeSubTitle, buffer))
      } else if (buffer.length > 0) {
        sectionBlocks.push(...parseBlocks(buffer))
      }
      buffer = []
    }

    for (const line of currentSectionLines) {
      const trimmed = line.trim()
      if (trimmed.startsWith('### ')) {
        flushBuffer()
        activeSubTitle = trimmed.slice(4).trim()
      } else {
        buffer.push(line)
      }
    }
    flushBuffer()

    sections.push({
      id: cleanTitle
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, ''),
      indexLabel,
      title: cleanTitle,
      rawTitle: currentSectionTitle,
      blocks: sectionBlocks,
    })
  }

  for (let i = firstSectionIdx; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (trimmed.startsWith('## ')) {
      flushSection()
      currentSectionTitle = trimmed.slice(3).trim()
      currentSectionLines = []
    } else {
      currentSectionLines.push(lines[i])
    }
  }
  flushSection()

  return {
    slug,
    rawTitle,
    eyebrow,
    headline,
    meta,
    sections,
  }
}

export function getProposalBySlug(slug) {
  if (!slug) return null
  const normalizedSlug = String(slug).trim().toLowerCase()

  for (const [filePath, moduleOrText] of Object.entries(proposalModules)) {
    const match = filePath.match(/\/([^/]+)\.md$/i)
    if (match && match[1].toLowerCase() === normalizedSlug) {
      const rawContent = typeof moduleOrText === 'string' ? moduleOrText : moduleOrText?.default
      return parseProposalMarkdown(rawContent, normalizedSlug)
    }
  }

  return null
}

export function listProposalSlugs() {
  return Object.keys(proposalModules)
    .map((filePath) => {
      const match = filePath.match(/\/([^/]+)\.md$/i)
      return match ? match[1] : null
    })
    .filter(Boolean)
}
