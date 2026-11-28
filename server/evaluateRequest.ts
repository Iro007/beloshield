import {
  buildInitialTransactions,
  COUNTRY_META,
  createDynamicAccount,
  INITIAL_ACCOUNTS,
  normalizeBelotag,
} from '../src/data/mockNetwork';
import { buildWebhookPayload, evaluateTransaction } from '../src/engine/amlEngine';
import type { CountryCode } from '../src/types/aml';

const MAX_BODY_BYTES = 8192;

export async function evaluateRequest(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Usa POST.' }, { status: 405, headers: { Allow: 'POST' } });
  }

  let input: Record<string, unknown>;
  const reader = request.body?.getReader();
  try {
    const decoder = new TextDecoder();
    let body = '';
    let size = 0;
    if (reader) {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY_BYTES) {
          void reader.cancel().catch(() => undefined);
          return Response.json({ error: 'El cuerpo supera 8 KiB.' }, { status: 413 });
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
    }
    const parsed = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return Response.json({ error: 'Se espera un objeto JSON.' }, { status: 400 });
    }
    input = parsed;
  } catch {
    return Response.json({ error: 'JSON inválido.' }, { status: 400 });
  } finally {
    reader?.releaseLock();
  }

  const { sender_belotag, recipient_belotag, amount, note, corridor, asset } = input;
  if (
    typeof sender_belotag !== 'string' || typeof recipient_belotag !== 'string' ||
    typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 ||
    typeof note !== 'string' || typeof corridor !== 'string' || asset !== 'USDC'
  ) {
    return Response.json({ error: 'Revisa belotags, monto, nota, corredor y activo USDC.' }, { status: 400 });
  }

  const sender = INITIAL_ACCOUNTS.find((account) => account.handle === normalizeBelotag(sender_belotag));
  const recipientTag = normalizeBelotag(recipient_belotag);
  const route = /^([A-Z]{2})->([A-Z]{2})$/.exec(corridor);
  const country = route?.[2] as CountryCode | undefined;
  if (!sender || !recipientTag || sender.handle === recipientTag ||
      route?.[1] !== sender.country || !country || !Object.hasOwn(COUNTRY_META, country)) {
    return Response.json({ error: 'Remitente, destinatario o corredor inválido para la demo.' }, { status: 422 });
  }

  const knownRecipient = INITIAL_ACCOUNTS.find((account) => account.handle === recipientTag);
  if (knownRecipient && knownRecipient.country !== country) {
    return Response.json({ error: 'El corredor difiere del país del destinatario.' }, { status: 422 });
  }
  const recipient = knownRecipient ?? createDynamicAccount(recipientTag, country, INITIAL_ACCOUNTS.length);
  const accounts = knownRecipient ? INITIAL_ACCOUNTS : [...INITIAL_ACCOUNTS, recipient];
  const baseline = buildInitialTransactions();
  const seedIndex = baseline.findIndex((tx) => tx.id === input.tx_id);
  const history = seedIndex < 0 ? baseline : baseline.slice(0, seedIndex);
  const evaluation = evaluateTransaction({
    senderId: sender.id,
    recipientId: recipient.id,
    amountUsdc: amount,
    concept: note,
  }, accounts, history);

  const payload = buildWebhookPayload({
    id: typeof input.tx_id === 'string' ? input.tx_id : 'DEMO',
    timestamp: new Date().toISOString(),
    senderId: sender.id,
    recipientId: recipient.id,
    fromCountry: sender.country,
    toCountry: recipient.country,
    amountUsdc: amount,
    concept: note,
    evaluation,
    settled: false,
    verificationStatus: evaluation.decision === 'PROGRESSIVE_VERIFY_AML' ? 'pending' : 'none',
    analystStatus: 'open',
  }, accounts);
  return Response.json(payload.response);
}
