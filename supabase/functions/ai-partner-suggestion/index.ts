import { serve } from "@hono/node-server";
import { Hono } from "hono";

const app = new Hono();

// CONFIGURATION : le token HF vient des secrets Supabase (HF_TOKEN)
// Ne JAMAIS mettre la clé en dur dans ce fichier ; elle est fournie par l'utilisateur via supabase secrets set
const HF_MODEL = "meta-llama/Meta-Llama-3-8B-Instruct"; // modèle gratuit recommandé

interface SuggestionRequest {
  full_name: string;
  display_name: string;
  partner_type: string;
  company_name: string;
  status: string;
  created_at: string;
};

app.post("/chat", async (c) => {
  try {
    const { full_name, display_name, partner_type, company_name, status, created_at } =
      await c.req.json();

    const prompt = `En français, analyse cette demande de partenariat et donne une recommandation.

Informations :
- Nom : ${display_name || full_name || "Non fourni"}
- Type : ${partner_type || "Non défini"}
- Entreprise : ${company_name || "Non précisé"}
- Statut : ${status || "pending"}
- Date : ${created_at || "Non connu"}

Réponds au format markdown avec :
1. Contexte 1 phrase
2. Recommendation : Approuver / Rejeter
3. Raison concise (1 phrase)
4. Code de parrainage suggéré (format: PARTN-XXXXX)

Soyis direct, professionnel, maximum 2 paragraphes.`;

    const response = await fetch(
      `https://api-inference.huggingface.co/models/${HF_MODEL}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${Deno.env.get("HF_TOKEN")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inputs: prompt,
          parameters: {
            temperature: 0.3,
            max_new_tokens: 300,
            return_full_text: false,
          },
        }),
      }
    );

    const data = await response.json();

    const suggestion =
      Array.isArray(data) && data[0]?.generated_text
        ? data[0].generated_text
        : data?.generated_text ||
          "Désolé, impossible de générer de suggestion pour le moment.";

    return c.json({ success: true, suggestion });
  } catch (error: any) {
    console.error("[HF Edge Function] Erreur :", error);
    return c.json({ success: false, error: error.message }, 500);
  }
});

serve({ port: Deno.env.get("PORT") || 5000 }, app);