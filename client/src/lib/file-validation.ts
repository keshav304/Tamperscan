interface ValidationResult {
  valid: boolean;
  error?: string;
}

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

export async function validateFile(file: File): Promise<ValidationResult> {
  // Check file type (MIME or extension)
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return { valid: false, error: 'Please select a PDF file.' };
  }

  // Check file size
  if (file.size > MAX_FILE_SIZE) {
    return { valid: false, error: 'File exceeds the 50 MB limit.' };
  }

  if (file.size === 0) {
    return { valid: false, error: 'The file is empty.' };
  }

  // Check magic bytes
  try {
    const header = await readFileHeader(file, 5);
    const isPDF = PDF_MAGIC_BYTES.every((byte, i) => header[i] === byte);
    if (!isPDF) {
      return { valid: false, error: 'This file does not appear to be a valid PDF.' };
    }
  } catch {
    return { valid: false, error: 'Unable to read the file.' };
  }

  return { valid: true };
}

function readFileHeader(file: File, bytes: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error('Failed to read file as ArrayBuffer'));
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file.slice(0, bytes));
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
