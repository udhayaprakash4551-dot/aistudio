import crypto from 'crypto';
import fs from 'fs';
import JSZip from 'jszip';

export interface FileIntegrityResult {
  valid: boolean;
  sizeBytes: number;
  checksumSha256: string;
  error?: string;
}

const MAX_ZIP_ENTRIES = 600;
const MAX_ZIP_UNCOMPRESSED_BYTES = 120 * 1024 * 1024; // 120 MB zip-bomb cap

export async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function readHeaderBytes(filePath: string, length = 512): Promise<Buffer> {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

function hasPrefix(buf: Buffer, bytes: readonly number[]): boolean {
  if (buf.length < bytes.length) {
    return false;
  }
  return bytes.every((byte, idx) => buf[idx] === byte);
}

function isLikelyPlainText(buf: Buffer): boolean {
  if (buf.length === 0) {
    return false;
  }
  // Allow UTF-16 BOMs
  if (
    (buf[0] === 0xff && buf[1] === 0xfe) ||
    (buf[0] === 0xfe && buf[1] === 0xff)
  ) {
    return true;
  }
  let suspiciousCount = 0;
  for (let i = 0; i < buf.length; i += 1) {
    const byte = buf[i];
    if (byte === 0) {
      return false;
    }
    if (byte < 0x09 || (byte > 0x0d && byte < 0x20)) {
      suspiciousCount += 1;
    }
  }
  return suspiciousCount / buf.length < 0.08;
}

export async function validateUploadedFileIntegrity(
  filePath: string,
  extension: string
): Promise<FileIntegrityResult> {
  const stats = await fs.promises.stat(filePath);
  const checksumSha256 = await computeFileSha256(filePath);

  if (stats.size <= 0) {
    return {
      valid: false,
      sizeBytes: 0,
      checksumSha256,
      error: 'The uploaded file is empty (0 bytes) and cannot be processed.',
    };
  }

  const header = await readHeaderBytes(filePath, 512);
  const ext = extension.toLowerCase();

  if (ext === '.pdf') {
    const pdfIndex = header.indexOf('%PDF-');
    if (pdfIndex === -1 || pdfIndex > 64) {
      return {
        valid: false,
        sizeBytes: stats.size,
        checksumSha256,
        error:
          'Corrupted or invalid PDF file: missing standard %PDF- header signature.',
      };
    }
  } else if (ext === '.docx' || ext === '.pptx' || ext === '.xlsx') {
    if (!hasPrefix(header, [0x50, 0x4b, 0x03, 0x04])) {
      return {
        valid: false,
        sizeBytes: stats.size,
        checksumSha256,
        error: `Corrupted or invalid ${ext.toUpperCase()} archive: expected OpenXML ZIP signature.`,
      };
    }
  } else if (ext === '.png') {
    if (
      !hasPrefix(header, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    ) {
      return {
        valid: false,
        sizeBytes: stats.size,
        checksumSha256,
        error: 'Corrupted or invalid PNG image signature.',
      };
    }
  } else if (ext === '.jpg' || ext === '.jpeg') {
    if (!hasPrefix(header, [0xff, 0xd8, 0xff])) {
      return {
        valid: false,
        sizeBytes: stats.size,
        checksumSha256,
        error: 'Corrupted or invalid JPEG image signature.',
      };
    }
  } else if (ext === '.webp') {
    const riff = header.subarray(0, 4).toString('ascii') === 'RIFF';
    const webp = header.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!riff || !webp) {
      return {
        valid: false,
        sizeBytes: stats.size,
        checksumSha256,
        error: 'Corrupted or invalid WebP image signature.',
      };
    }
  } else if (ext === '.txt' || ext === '.csv') {
    if (!isLikelyPlainText(header)) {
      return {
        valid: false,
        sizeBytes: stats.size,
        checksumSha256,
        error: `File "${ext}" appears to contain binary or corrupted data rather than readable text.`,
      };
    }
  }

  return {
    valid: true,
    sizeBytes: stats.size,
    checksumSha256,
  };
}

/**
 * Loads an OpenXML ZIP safely while guarding against zip bombs and excessive archive entries.
 */
export async function loadSafeZipArchive(buffer: Buffer): Promise<JSZip> {
  const zip = await JSZip.loadAsync(buffer);
  const entryNames = Object.keys(zip.files);

  if (entryNames.length > MAX_ZIP_ENTRIES) {
    throw new Error(
      `Archive contains too many entries (${entryNames.length} > ${MAX_ZIP_ENTRIES}).`
    );
  }

  let totalUncompressed = 0;
  for (const name of entryNames) {
    const entry = zip.files[name];
    const meta = entry as unknown as {
      _data?: { uncompressedSize?: number };
    };
    const size = meta._data?.uncompressedSize ?? 0;
    if (Number.isFinite(size) && size > 0) {
      totalUncompressed += size;
    }
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error(
        'Archive uncompressed size exceeds safety limits and was rejected.'
      );
    }
  }

  return zip;
}
