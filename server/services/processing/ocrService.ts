import { PNG } from 'pngjs';
import { createWorker, type Worker } from 'tesseract.js';
import { cleanExtractedText } from './normalizationService.ts';

export interface OcrResult {
  text: string;
  paragraphs: string[];
  confidence: number;
  warnings: string[];
}

const OCR_TIMEOUT_MS = 45_000;

let workerPromise: Promise<Worker> | null = null;
let ocrQueue: Promise<unknown> = Promise.resolve();

async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      // Quiet logger to keep server output clean
      logger: () => undefined,
    }).catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

function runSerialized<T>(task: () => Promise<T>): Promise<T> {
  const result = ocrQueue.then(task, task);
  ocrQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

export async function recognizeImageBuffer(
  imageBuffer: Buffer,
  sourceLabel = 'image'
): Promise<OcrResult> {
  if (imageBuffer.length === 0) {
    throw new Error(`Cannot run OCR on empty ${sourceLabel} buffer.`);
  }

  return runSerialized(async () => {
    const worker = await getOcrWorker();

    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(
          new Error(
            `OCR timed out after ${Math.round(OCR_TIMEOUT_MS / 1000)} seconds for ${sourceLabel}.`
          )
        );
      }, OCR_TIMEOUT_MS);
    });

    try {
      const recognition = await Promise.race([
        worker.recognize(imageBuffer),
        timeoutPromise,
      ]);

      const cleaned = cleanExtractedText(recognition.data.text ?? '');
      const confidence = Number.isFinite(recognition.data.confidence)
        ? Math.round(recognition.data.confidence * 10) / 10
        : 0;

      const paragraphs = cleaned
        .split(/\n{2,}/)
        .map((part) => part.trim())
        .filter(Boolean);

      const warnings: string[] = [];
      if (!cleaned) {
        warnings.push(
          `OCR completed for ${sourceLabel} but detected no legible text.`
        );
      } else if (confidence > 0 && confidence < 55) {
        warnings.push(
          `Low OCR confidence (${confidence}%) on ${sourceLabel}; review extracted text carefully.`
        );
      }

      return {
        text: cleaned,
        paragraphs,
        confidence,
        warnings,
      };
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  });
}

/**
 * Encodes raw decoded PDF.js image pixels (1bpp grayscale, 24bpp RGB, or 32bpp RGBA)
 * into a PNG buffer suitable for Tesseract.js OCR.
 */
export function encodeRawImageToPng(
  width: number,
  height: number,
  data: Uint8Array | Uint8ClampedArray,
  kind: number
): Buffer {
  const png = new PNG({ width, height });
  const pixelCount = width * height;

  // PDF.js ImageKind: GRAYSCALE_1BPP = 1, RGB_24BPP = 2, RGBA_32BPP = 3
  if (kind === 3 && data.length >= pixelCount * 4) {
    for (let i = 0; i < pixelCount * 4; i += 1) {
      png.data[i] = data[i];
    }
  } else if (kind === 2 && data.length >= pixelCount * 3) {
    for (let p = 0; p < pixelCount; p += 1) {
      const src = p * 3;
      const dst = p * 4;
      png.data[dst] = data[src];
      png.data[dst + 1] = data[src + 1];
      png.data[dst + 2] = data[src + 2];
      png.data[dst + 3] = 255;
    }
  } else if (kind === 1) {
    // 1 bit per pixel, row-padded to byte boundary
    const rowBytes = Math.ceil(width / 8);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const byteIndex = y * rowBytes + (x >> 3);
        const bit = (data[byteIndex] >> (7 - (x & 7))) & 1;
        const val = bit ? 255 : 0;
        const dst = (y * width + x) * 4;
        png.data[dst] = val;
        png.data[dst + 1] = val;
        png.data[dst + 2] = val;
        png.data[dst + 3] = 255;
      }
    }
  } else if (data.length >= pixelCount) {
    // 8-bit grayscale fallback
    for (let p = 0; p < pixelCount; p += 1) {
      const val = data[p];
      const dst = p * 4;
      png.data[dst] = val;
      png.data[dst + 1] = val;
      png.data[dst + 2] = val;
      png.data[dst + 3] = 255;
    }
  } else {
    throw new Error('Unsupported raw PDF image buffer layout for OCR.');
  }

  return PNG.sync.write(png);
}
