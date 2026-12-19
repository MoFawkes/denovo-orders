// Thin wrapper around the Anthropic Messages API for the judgment/extraction
// step (deciding whether an email is genuine, pulling out PO/style/date
// fields). Asks for strict JSON and throws if the model doesn't comply —
// callers treat a throw the same as "needs review", never as a silent skip.

const API_URL = 'https://api.anthropic.com/v1/messages';
// Haiku is enough for the text automations: classify genuine/not + pull a
// handful of structured fields out of a fairly formulaic email. Anything the
// model is unsure about gets flagged Needs Review by the caller rather than
// guessed, so a cheaper/less capable model mainly shifts a few more
// borderline cases into that bucket rather than causing silent wrong answers.
// Callers that read handwriting off photos (draft-packing-list.mjs) override
// `model` with Sonnet — a misread digit there becomes a wrong carton count,
// not just a Needs Review flag, so the stronger vision model earns its cost.
const MODEL = 'claude-haiku-4-5-20251001';

// `images`: optional array of { mediaType, data } (base64, no data: prefix)
// sent as vision inputs ahead of the prompt text.
export async function extractJson({ apiKey, system, prompt, maxTokens = 1024, model = MODEL, images = [], documents = [], validate = null, schema = null }) {
  const content = [
    ...documents.map((document) => ({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: document.data } })),
    ...images.map((img) => ({
      type: 'image',
      source: { type: 'base64', media_type: img.mediaType, data: img.data },
    })),
    { type: 'text', text: prompt },
  ];

  const attempts = validate ? 3 : 2;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system,
        ...(schema && { output_config: { format: { type: 'json_schema', schema } } }),
        messages: [{ role: 'user', content }],
      }),
    });

    if (!res.ok) {
      const errorBody = await res.text();
      if (attempt < attempts && (res.status === 429 || res.status >= 500)) continue;
      throw new Error(`Anthropic API error: ${res.status} ${errorBody}`);
    }

    const json = await res.json();
    const responseText = json.content
      ?.filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('') ?? '';
    // Never salvage a nested object from a partial packing list.
    const candidate = validate ? responseText.trim() : responseText.match(/\{[\s\S]*\}/)?.[0];
    let reason = 'missing JSON';
    if (json.stop_reason === 'max_tokens') {
      reason = 'truncated JSON';
      if (validate) maxTokens = Math.min(maxTokens * 2, 16384);
    } else if (candidate) {
      let parsed;
      try {
        parsed = JSON.parse(candidate);
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        reason = 'malformed JSON';
      }
      if (parsed !== undefined) {
        if (!validate || validate(parsed)) return parsed;
        reason = 'invalid JSON structure';
      }
    }

    const types = json.content?.map((block) => block.type).join(',') || 'none';
    const details = `${reason}; stop_reason=${json.stop_reason ?? 'unknown'}; content_types=${types}`;
    if (attempt === attempts) throw new Error(`Extraction failed after ${attempts} attempts: ${details}`);
    console.warn(`Extraction attempt ${attempt}/${attempts}: ${details}; retrying.`);
  }
}
