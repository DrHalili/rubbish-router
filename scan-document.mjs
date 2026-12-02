import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
export const scanUploadLimit = 24 * 1024 * 1024;
const pageLimit = 10;
const processOptions = { timeout: 35_000, maxBuffer: 32 * 1024, env: { PATH: process.env.PATH || '/usr/bin:/bin' } };

function detectFile(data) {
  const head = data.subarray(0, 12).toString('latin1');
  if (head.startsWith('%PDF-')) return 'pdf';
  if (head.startsWith('\xff\xd8\xff')) return 'jpg';
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'gif';
  if (head.startsWith('BM')) return 'bmp';
  if (head.startsWith('II*\0') || head.startsWith('MM\0*')) return 'tiff';
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'webp';
  if (head.slice(4, 8) === 'ftyp') {
    const brands = data.subarray(8, Math.min(data.readUInt32BE(0), 64)).toString('ascii');
    if (/avif|avis/.test(brands)) return 'avif';
    if (/heic|heix|hevc|hevx|mif1|msf1/.test(brands)) return 'heic';
  }
  return null;
}

async function renderHeif(source, destination) {
  const commands = [process.env.HEIF_CONVERT_PATH, 'heif-convert', '/opt/homebrew/bin/heif-convert', '/usr/local/bin/heif-convert',
    join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/bin/override/heif-convert')].filter(Boolean);
  for (const command of commands) {
    try {
      // Preserve the primary HEIF image and rotation. Some macOS decoders
      // select an auxiliary preview for files with additional image data.
      await run(command, ['-q', '94', source, destination], processOptions);
      return true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return false;
}

export async function renderScanFile(data) {
  const format = detectFile(data);
  if (!format) return { status: 415, error: 'Choose a supported image or PDF.' };
  if (process.platform !== 'darwin' && !['pdf', 'heic', 'avif'].includes(format)) {
    return { status: 415, error: 'This image needs a local Mac converter. Try JPEG or PNG.' };
  }
  const folder = await mkdtemp(join(tmpdir(), 'rubbish-router-scan-'));
  try {
    const source = join(folder, `input.${format}`);
    await writeFile(source, data, { mode: 0o600 });
    let pageCount = 1;
    if (format === 'pdf') {
      if (process.platform === 'darwin') {
        const renderer = resolve(import.meta.dirname, 'render-scan-pdf.js');
        const { stdout } = await run('/usr/bin/osascript', ['-l', 'JavaScript', renderer, source, folder, String(pageLimit)], processOptions);
        pageCount = Number(stdout.trim());
      } else {
        await run('pdftoppm', ['-f', '1', '-l', String(pageLimit + 1), '-scale-to', '2600',
          '-jpeg', '-jpegopt', 'quality=94', source, join(folder, 'page')], processOptions);
      }
    } else {
      const destination = join(folder, 'page-1.jpg');
      const converted = ['heic', 'avif'].includes(format) && await renderHeif(source, destination);
      if (!converted && process.platform !== 'darwin') {
        return { status: 415, error: 'HEIC conversion requires libheif (heif-convert) on this system.' };
      }
      if (!converted) {
        await run('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '94', '-Z', '3000',
          source, '--out', destination], processOptions);
      }
    }
    const files = (await readdir(folder)).filter(name => /^page-\d+(?:-\d+)?\.jpg$/.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (!files.length) throw new Error('No pages rendered.');
    const pages = await Promise.all(files.slice(0, pageLimit).map(async file => (await readFile(join(folder, file))).toString('base64')));
    const limited = pageCount > pageLimit || files.length > pageLimit;
    return { status: 200, pages, limited };
  } catch (error) {
    const message = error.code === 'ENOENT' && format === 'pdf'
      ? 'PDF reading on this system requires Poppler (pdftoppm).'
      : format === 'pdf' ? 'This PDF could not be opened. Check whether it is damaged or password-protected.'
      : 'This image could not be opened. Try a different export or photo.';
    return { status: 422, error: message };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
