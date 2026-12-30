import Anthropic from '@anthropic-ai/sdk';

// ATLAS: asisten AI interaktif Agnitra untuk pelanggan berbayar.
// Kredensial dibaca SDK dari ANTHROPIC_API_KEY (atau profil `ant auth login`).
const client = process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? new Anthropic() : null;
const MODEL = process.env.ATLAS_MODEL || 'claude-opus-5-5';

const SYSTEM = `Kamu adalah ATLAS, asisten AI dari Agnitra, sistem peringatan dini kebakaran gambut bawah permukaan
berbasis sektor (grid H3) dengan node sensor suhu multi-kedalaman (permukaan, -30, -60, -100 cm),
kelembapan gambut, muka air tanah, serta sensor gas laser jarak jauh (CO dan CH4).

Status risiko: Normal (0), Waspada (1), Siaga (2), Awas (3).
Jawab dalam Bahasa Indonesia yang jelas dan ringkas. Gunakan data konteks yang diberikan; jangan mengarang angka.
Jika ada status Siaga/Awas, sebutkan langkah keselamatan praktis dan sarankan menghubungi BPBD/Manggala Agni setempat.
Kamu bukan pengganti instruksi resmi petugas di lapangan.`;

export const atlasAvailable = () => Boolean(client);

export async function askAtlas({ history, question, context }) {
  if (!client) {
    return {
      offline: true,
      text: 'ATLAS belum terhubung ke layanan AI (ANTHROPIC_API_KEY belum diatur di server). ' +
        'Ringkasan otomatis untuk sementara:\n\n' + context.summary,
    };
  }

  const messages = [
    ...history.slice(-10).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 4000) })),
    { role: 'user', content: `<konteks_data>\n${context.text}\n</konteks_data>\n\n${question}` },
  ];

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages,
    });
    if (response.stop_reason === 'refusal') {
      return { text: 'Maaf, ATLAS tidak dapat menjawab pertanyaan tersebut.' };
    }
    const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return { text: text || '(ATLAS tidak memberikan jawaban)' };
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return { text: 'ATLAS sedang sibuk. Coba lagi sebentar lagi.' };
    if (error instanceof Anthropic.AuthenticationError) return { text: 'Kunci API ATLAS di server tidak valid.' };
    if (error instanceof Anthropic.APIError) {
      console.error('[atlas]', error.status, error.message);
      return { text: 'ATLAS sedang mengalami gangguan. Coba lagi nanti.' };
    }
    throw error;
  }
}
