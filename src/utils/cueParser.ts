import { CueType, MediaKind, ScriptCue } from '../types/prompter';

const CUE_REGEX = /\[\[(SHOW\+PIP|SHOW|SCREEN\+PIP|SCREEN|CAMERA)(?::\s*([^\]]*?))?\]\]/gi;

export function classifySourceAndNormalizeEmbed(
  rawSource: string,
  knownLocalKind?: 'image' | 'video' | 'pdf'
): { mediaKind: MediaKind; embedUrl: string; originalUrl: string } {
  const trimmed = rawSource.trim();
  if (!trimmed) {
    return { mediaKind: 'embed', embedUrl: '', originalUrl: '' };
  }

  if (trimmed.startsWith('local://')) {
    return {
      mediaKind: knownLocalKind || 'image',
      embedUrl: trimmed,
      originalUrl: trimmed,
    };
  }

  const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const url = new URL(normalizedUrl);
    const host = url.hostname.toLowerCase();
    const pathLower = url.pathname.toLowerCase();

    // Direct image URLs
    if (/\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(pathLower)) {
      return { mediaKind: 'image', embedUrl: normalizedUrl, originalUrl: normalizedUrl };
    }

    // Direct video URLs
    if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(pathLower)) {
      return { mediaKind: 'video', embedUrl: normalizedUrl, originalUrl: normalizedUrl };
    }

    // Direct PDF URLs
    if (/\.pdf$/i.test(pathLower)) {
      return { mediaKind: 'pdf', embedUrl: normalizedUrl, originalUrl: normalizedUrl };
    }

    // YouTube
    if (host.includes('youtube.com') || host === 'youtu.be') {
      let videoId = '';
      if (host === 'youtu.be') {
        videoId = url.pathname.replace(/^\//, '').split('/')[0];
      } else if (url.pathname.startsWith('/shorts/')) {
        videoId = url.pathname.split('/')[2] || '';
      } else if (url.pathname.startsWith('/embed/')) {
        videoId = url.pathname.split('/')[2] || '';
      } else {
        videoId = url.searchParams.get('v') || '';
      }
      if (videoId) {
        return {
          mediaKind: 'embed',
          embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`,
          originalUrl: normalizedUrl,
        };
      }
    }

    // Vimeo
    if (host.includes('vimeo.com')) {
      const match = url.pathname.match(/\/(\d+)/);
      if (match?.[1]) {
        return {
          mediaKind: 'embed',
          embedUrl: `https://player.vimeo.com/video/${match[1]}?autoplay=1`,
          originalUrl: normalizedUrl,
        };
      }
    }

    // Google Slides
    if (host.includes('docs.google.com') && url.pathname.includes('/presentation/d/')) {
      const match = url.pathname.match(/\/presentation\/d\/([^/]+)/);
      if (match?.[1]) {
        return {
          mediaKind: 'embed',
          embedUrl: `https://docs.google.com/presentation/d/${match[1]}/embed?start=false&loop=false`,
          originalUrl: normalizedUrl,
        };
      }
    }

    // Figma
    if (host.includes('figma.com') && !url.pathname.startsWith('/embed')) {
      return {
        mediaKind: 'embed',
        embedUrl: `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(
          normalizedUrl
        )}`,
        originalUrl: normalizedUrl,
      };
    }

    return { mediaKind: 'embed', embedUrl: normalizedUrl, originalUrl: normalizedUrl };
  } catch {
    return { mediaKind: 'embed', embedUrl: trimmed, originalUrl: trimmed };
  }
}

export function parseScriptCues(
  content: string,
  localAssetKinds?: Record<string, 'image' | 'video' | 'pdf'>
): ScriptCue[] {
  const cues: ScriptCue[] = [];
  const lines = content.split(/\n/);
  let runningOffset = 0;

  lines.forEach((line, lineIndex) => {
    const regex = new RegExp(CUE_REGEX.source, 'gi');
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      const keyword = match[1].toUpperCase();
      const body = (match[2] || '').trim();
      const pipCamera = keyword.includes('+PIP');

      let type: CueType = 'media';
      let label = 'Media';
      let rawSource = '';

      if (keyword.startsWith('CAMERA')) {
        type = 'camera';
        label = body || 'Back to camera';
        cues.push({
          id: `cue-${lineIndex}-${match.index}`,
          lineIndex,
          type,
          label,
          source: '',
          originalUrl: '',
          mediaKind: 'camera',
          pipCamera: false,
          rawTag: match[0],
          startOffset: runningOffset + match.index,
          endOffset: runningOffset + match.index + match[0].length,
        });
        continue;
      }

      if (keyword.startsWith('SCREEN')) {
        type = 'screen';
        label = body || 'Screen share';
        cues.push({
          id: `cue-${lineIndex}-${match.index}`,
          lineIndex,
          type,
          label,
          source: 'screen://active',
          originalUrl: 'screen://active',
          mediaKind: 'screen',
          pipCamera,
          rawTag: match[0],
          startOffset: runningOffset + match.index,
          endOffset: runningOffset + match.index + match[0].length,
        });
        continue;
      }

      // SHOW or SHOW+PIP
      if (body.includes('|')) {
        const pipeIdx = body.indexOf('|');
        label = body.slice(0, pipeIdx).trim() || 'Visual cue';
        rawSource = body.slice(pipeIdx + 1).trim();
      } else {
        rawSource = body;
        label = deriveLabelFromSource(rawSource);
      }

      let localKind: 'image' | 'video' | 'pdf' | undefined;
      if (rawSource.startsWith('local://') && localAssetKinds) {
        const assetId = rawSource.replace('local://', '');
        localKind = localAssetKinds[assetId];
      }

      const classified = classifySourceAndNormalizeEmbed(rawSource, localKind);
      cues.push({
        id: `cue-${lineIndex}-${match.index}`,
        lineIndex,
        type: 'media',
        label,
        source: classified.embedUrl,
        originalUrl: classified.originalUrl,
        mediaKind: classified.mediaKind,
        pipCamera,
        rawTag: match[0],
        startOffset: runningOffset + match.index,
        endOffset: runningOffset + match.index + match[0].length,
      });
    }

    runningOffset += line.length + 1;
  });

  return cues;
}

function deriveLabelFromSource(source: string): string {
  if (!source) return 'Visual cue';
  if (source.startsWith('local://')) return 'Uploaded media';
  try {
    const parsed = new URL(/^https?:\/\//i.test(source) ? source : `https://${source}`);
    const lastSeg = parsed.pathname.split('/').filter(Boolean).pop();
    if (lastSeg && lastSeg.length <= 28) {
      return decodeURIComponent(lastSeg);
    }
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return source.slice(0, 28);
  }
}

export function formatCueTag(params: {
  type: CueType;
  label?: string;
  source?: string;
  pipCamera?: boolean;
}): string {
  if (params.type === 'camera') {
    return '[[CAMERA]]';
  }
  if (params.type === 'screen') {
    const key = params.pipCamera ? 'SCREEN+PIP' : 'SCREEN';
    const label = params.label?.trim() || 'Screen Share';
    return `[[${key}: ${label}]]`;
  }
  const key = params.pipCamera ? 'SHOW+PIP' : 'SHOW';
  const label = params.label?.trim() || 'Slide';
  const source = params.source?.trim() || '';
  return `[[${key}: ${label} | ${source}]]`;
}

export function stripCueTagsForWordCount(content: string): string {
  return content.replace(new RegExp(CUE_REGEX.source, 'gi'), ' ');
}

export type LineSegment =
  | { kind: 'text'; text: string }
  | { kind: 'cue'; cue: ScriptCue };

export function splitLineIntoSegments(
  line: string,
  lineIndex: number,
  localAssetKinds?: Record<string, 'image' | 'video' | 'pdf'>
): LineSegment[] {
  const segments: LineSegment[] = [];
  const regex = new RegExp(CUE_REGEX.source, 'gi');
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const lineCues = parseScriptCues(line, localAssetKinds);
  let cuePtr = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', text: line.slice(lastIndex, match.index) });
    }
    const parsedCue = lineCues[cuePtr++];
    if (parsedCue) {
      segments.push({
        kind: 'cue',
        cue: {
          ...parsedCue,
          id: `cue-${lineIndex}-${match.index}`,
          lineIndex,
        },
      });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    segments.push({ kind: 'text', text: line.slice(lastIndex) });
  }

  return segments;
}
