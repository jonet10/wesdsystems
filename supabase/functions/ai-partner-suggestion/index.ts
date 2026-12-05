/**
 * Supabase Edge Function: ai-partner-suggestion
 * -----------------------------------------------------------------------------
 * Analyse une demande de partenariat via Google Gemini et renvoie une
 * recommandation en markdown.
 *
 * Secret requis :
 *   GEMINI_API_KEY  -> clé Google AI Studio (https://aistudio.google.com/apikey)
 *   (optionnel) GEMINI_MODEL -> défaut : gemini-2.5-flash
 *
 * Déploiement :
 *   supabase functions deploy ai-partner-suggestion
 */

const getCorsHeaders = (origin: string | null) => {
  const configured = (Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowOrigin = configured.length > 0
    ? (origin && configured.includes(origin) ? origin : configured[0])
    : origin || "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
};

const json = (data: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash";

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req.headers.get("Origin"));

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ success: false, error: "Method not allowed" }, 405, corsHeaders);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const {
      full_name,
      display_name,
      partner_type,
      company_name,
      status,
      created_at,
    } = body ?? {};

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return json(
        { success: false, error: "GEMINI_API_KEY n'est pas configuré sur le projet Supabase." },
        500,
        corsHeaders,
      );
    }

    const prompt = `Analyse cette demande de partenariat.

Informations :
- Nom : ${display_name || full_name || "Non fourni"}
- Type : ${partner_type || "Non défini"}
- Entreprise : ${company_name || "Non précisé"}
- Statut : ${status || "pending"}
- Date : ${created_at || "Non connu"}

Réponds au format markdown avec :
1. Contexte (1 phrase)
2. Recommandation : Approuver / Rejeter
3. Raison concise (1 phrase)
4. Code de parrainage suggéré (format : PARTN-XXXXX)

Sois direct, professionnel, maximum 2 paragraphes.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text:
                  "Tu es un assistant expert en évaluation de demandes de partenariat. Tu réponds toujours en français, de façon concise et professionnelle.",
              },
            ],
          },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 400,
          },
        }),
      },
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("[Gemini Edge Function] Réponse non OK :", response.status, detail);
      return json(
        {
          success: false,
          error: `Gemini a répondu ${response.status}.`,
          detail: detail.slice(0, 500),
        },
        response.status === 503 ? 503 : 502,
        corsHeaders,
      );
    }

    const data = await response.json();
    const parts = data?.candidates?.[0]?.content?.parts;
    const suggestion = Array.isArray(parts)
      ? parts.map((p: { text?: string }) => p.text || "").join("").trim()
      : "";

    if (!suggestion) {
      return json(
        {
          success: false,
          error: "Aucune suggestion générée (contenu bloqué ou vide).",
          detail: data?.promptFeedback ?? null,
        },
        502,
        corsHeaders,
      );
    }

    return json({ success: true, suggestion }, 200, corsHeaders);
  } catch (error) {
    console.error("[Gemini Edge Function] Erreur :", error);
    return json(
      { success: false, error: (error as Error).message },
      500,
      corsHeaders,
    );
  }
});
