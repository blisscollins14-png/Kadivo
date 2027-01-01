import { GoogleGenAI } from '@google/genai';

export interface AiReceiptVerificationResult {
  available: boolean;
  verified: boolean;
  isPaymentReceipt: boolean;
  transactionStatus: 'successful' | 'pending' | 'failed' | 'unknown';
  detectedBank: string;
  detectedAccountNumber: string;
  detectedAmount: number | null;
  detectedCurrency: string;
  detectedReference: string;
  appearsTampered: boolean;
  confidence: number;
  summary: string;
  reasons: string[];
}

export function isAiVerifierConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getAiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function digitsOnly(value: string): string {
  return String(value || '').replace(/\D/g, '');
}

export async function verifyPaymentReceiptWithAi(opts: {
  fileBuffer: Buffer;
  mimeType: string;
  expectedBank: string;
  expectedAccountNumber: string;
  expectedAmount: number;
  expectedCurrency: string;
  orderRef: string;
}): Promise<AiReceiptVerificationResult> {
  const ai = getAiClient();
  if (!ai) {
    return {
      available: false,
      verified: false,
      isPaymentReceipt: false,
      transactionStatus: 'unknown',
      detectedBank: '',
      detectedAccountNumber: '',
      detectedAmount: null,
      detectedCurrency: '',
      detectedReference: '',
      appearsTampered: false,
      confidence: 0,
      summary: 'AI receipt verification is not yet connected (GEMINI_API_KEY missing).',
      reasons: ['AI verification service is unavailable on the server.'],
    };
  }

  const contentBlock =
    opts.mimeType === 'application/pdf'
      ? {
          type: 'document' as const,
          mime_type: 'application/pdf' as const,
          data: opts.fileBuffer.toString('base64'),
        }
      : {
          type: 'image' as const,
          mime_type: opts.mimeType,
          data: opts.fileBuffer.toString('base64'),
        };

  const prompt = [
    'You are an automated bank transfer receipt verification engine.',
    'Inspect the uploaded receipt image or PDF carefully and extract all visible transfer details.',
    `Expected destination bank: ${opts.expectedBank}`,
    `Expected destination account number: ${opts.expectedAccountNumber}`,
    `Expected transfer amount: ${opts.expectedAmount} ${opts.expectedCurrency}`,
    `Order reference (may appear in narration): ${opts.orderRef}`,
    '',
    'Rules:',
    '- Determine honestly whether this file is a genuine bank transfer or payment confirmation receipt.',
    '- Extract the exact destination account number digits you can read.',
    '- Extract the numeric transfer amount (no commas or currency symbols; null if unreadable).',
    '- Set transactionStatus to "successful" only if the receipt explicitly shows success/completed/sent/paid.',
    '- Flag appearsTampered true if fonts look mismatched, numbers look pasted over, or key fields look edited/blanked out.',
    '- Do NOT invent or assume missing details.',
    '- Write a short, clear 1-sentence summary of what you detected.',
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [contentBlock, { type: 'text', text: prompt }] as never,
      system_instruction:
        'You verify payment receipts strictly from visual evidence. Be accurate, conservative, and never hallucinate matching account numbers or amounts.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isPaymentReceipt: { type: 'boolean' },
            transactionStatus: {
              type: 'string',
              enum: ['successful', 'pending', 'failed', 'unknown'],
            },
            detectedBank: { type: 'string' },
            detectedAccountNumber: { type: 'string' },
            detectedAmount: { type: 'number', nullable: true },
            detectedCurrency: { type: 'string' },
            detectedReference: { type: 'string' },
            appearsTampered: { type: 'boolean' },
            confidence: { type: 'number' },
            summary: { type: 'string' },
          },
          required: [
            'isPaymentReceipt',
            'transactionStatus',
            'detectedBank',
            'detectedAccountNumber',
            'detectedCurrency',
            'detectedReference',
            'appearsTampered',
            'confidence',
            'summary',
          ],
        },
      },
      store: false,
    });

    const raw = (interaction.output_text || '{}').trim();
    const parsed = JSON.parse(raw) as Partial<{
      isPaymentReceipt: boolean;
      transactionStatus: 'successful' | 'pending' | 'failed' | 'unknown';
      detectedBank: string;
      detectedAccountNumber: string;
      detectedAmount: number | null;
      detectedCurrency: string;
      detectedReference: string;
      appearsTampered: boolean;
      confidence: number;
      summary: string;
    }>;

    const isPaymentReceipt = Boolean(parsed.isPaymentReceipt);
    const transactionStatus = parsed.transactionStatus || 'unknown';
    const detectedBank = String(parsed.detectedBank || '').trim();
    const detectedAccountNumber = String(parsed.detectedAccountNumber || '').trim();
    const detectedAmount =
      typeof parsed.detectedAmount === 'number' && Number.isFinite(parsed.detectedAmount)
        ? parsed.detectedAmount
        : null;
    const detectedCurrency = String(parsed.detectedCurrency || '').trim().toUpperCase();
    const detectedReference = String(parsed.detectedReference || '').trim();
    const appearsTampered = Boolean(parsed.appearsTampered);
    const confidence = typeof parsed.confidence === 'number' ? Math.max(0, Math.min(1, parsed.confidence)) : 0;
    const summary = String(parsed.summary || '').trim() || 'Receipt screened.';

    const reasons: string[] = [];
    const expectedDigits = digitsOnly(opts.expectedAccountNumber);
    const detectedDigits = digitsOnly(detectedAccountNumber);

    if (!isPaymentReceipt) {
      reasons.push('The uploaded file was not recognized as a payment transfer receipt.');
    }
    if (appearsTampered) {
      reasons.push('Visual inconsistencies or possible editing were detected on the receipt.');
    }
    if (transactionStatus !== 'successful') {
      reasons.push(`Transfer status appears to be "${transactionStatus}" rather than successful.`);
    }
    if (expectedDigits && (!detectedDigits || !detectedDigits.includes(expectedDigits))) {
      reasons.push(
        detectedDigits
          ? `Detected destination account (${detectedDigits}) does not match ${expectedDigits}.`
          : `Could not clearly read destination account number ${expectedDigits}.`
      );
    }
    if (detectedAmount === null) {
      reasons.push('Could not clearly read the transfer amount from the receipt.');
    } else if (detectedAmount + 0.01 < opts.expectedAmount) {
      reasons.push(
        `Detected transfer amount (${detectedAmount}) is less than the required order total (${opts.expectedAmount}).`
      );
    }
    if (confidence < 0.72) {
      reasons.push('Image clarity or confidence was below the instant-verification threshold.');
    }

    const verified = reasons.length === 0;

    return {
      available: true,
      verified,
      isPaymentReceipt,
      transactionStatus,
      detectedBank,
      detectedAccountNumber,
      detectedAmount,
      detectedCurrency,
      detectedReference,
      appearsTampered,
      confidence,
      summary,
      reasons,
    };
  } catch (err) {
    return {
      available: true,
      verified: false,
      isPaymentReceipt: false,
      transactionStatus: 'unknown',
      detectedBank: '',
      detectedAccountNumber: '',
      detectedAmount: null,
      detectedCurrency: '',
      detectedReference: '',
      appearsTampered: false,
      confidence: 0,
      summary: 'AI receipt inspection encountered an error.',
      reasons: [err instanceof Error ? err.message : 'Unable to complete AI screening right now.'],
    };
  }
}
