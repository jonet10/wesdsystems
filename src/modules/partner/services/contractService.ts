/**
 * Service de génération de contrat pour les partenaires business
 *
 * Crée un contrat PDF dynamique après approbation admin
 * et l'envoie par email à l'administrateur de l'entreprise.
 *
 * Fonctionne avec une approche gratuite :
 * - Génération PDF côté serveur (Edge Function Supabase)
 * - Envoi via SendGrid Free Tier (100 emails/jour) ou SMTP standard
 */

import type { PartnerApplication } from "../types";

/**
 * Génère le contenu HTML du contrat
 */
export function generateContractHtml(application: PartnerApplication) {
  const { 
    businessName, 
    businessType, 
    contactName, 
    contactEmail, 
    countryName, 
    countryCode, 
    region, 
    paymentMethod,
    plan,
    subscriptionStatus
  } = application;

  const planLabels: Record<string, string> = {
    pro: "Plan Pro",
    free: "Plan Gratuit",
    trial: "Essai Gratuit",
  };

  const paymentLabels: Record<string, string> = {
    moncash: "MonCash",
    natcash: "NatCash",
    paypal: "PayPal",
    wise: "Wise",
    mobile_money: "Mobile Money",
    other: "Autre",
  };

  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Contrat WESd Systems - ${businessName}</title>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 800px; margin: 0 auto; padding: 20px; }
    .header { border-bottom: 2px solid #2d3748; padding-bottom: 20px; margin-bottom: 20px; }
    .contract-title { font-size: 24px; font-weight: bold; text-align: center; color: #2d3748; margin-bottom: 10px; }
    .subtitle { text-align: center; color: #4a5568; font-size: 14px; margin-bottom: 30px; }
    .section { margin-bottom: 30px; padding-bottom: 20px; border-bottom: 1px solid #e2e8f0; }
    .section-title { font-size: 18px; font-weight: bold; color = #2d3748; margin-bottom: 15px; display: flex; align-items: center; }
    .section-title::before { content: "•"; color: #667eea; margin-right: 10px; }
    .form-row { margin-bottom: 15px; display: flex; flex-direction: column; }
    .form-label { font-weight: bold; margin-bottom: 5px; display: block; }
    .form-value { margin-bottom: 5px; padding: 8px; background: #f7fafc; border-radius: 4px; }
    .footer { margin-top: 50px; font-size: 12px; color: #7f8c8d; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 20px; }
    .badge { display: inline-block; padding: 3px 8px; background: #e2e8f0; border-radius: 4px; font-size: 12px; margin-right: 5px; }
    .table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    .table th, .table td { border: 1px solid #ccc; padding: 8px; text-align: left; }
    .table th { background: #f8f9fa; font-weight: bold; }
    .signature-line { width: 100%; height: 40px; border-bottom: 1px solid #333; margin: 30px 0; }
  </style>
</head>
<body>
  <div class="header">
    <h1 class="contract-title">Contrat d'Utilisation WESd Systems</h1>
    <div class="subtitle">Entre ${businessName} et WESd Systems SARL</div>
  </div>

  <div class="section">
    <div class="section-title">Informations de l'entreprise</div>
    <div class="form-row">
      <span class="form-label">Nom de l'entreprise</span>
      <span class="form-value">${businessName}</span>
    </div>
    <div class="form-row">
      <span class="form-label">Type d'entreprise</span>
      <span class="form-value">${businessType}</span>
    </div>
    <div class="form-row">
      <span class="form-label">Pays</span>
      <span class="form-value">${countryName} (${countryCode})</span>
    </div>
    <div class="form-row">
      <span class="form-label">Région/État</span>
      <span class="form-value">${region}</span>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Coordonnées de contact</div>
    <div class="form-row">
      <span class="form-label">Nom du contact</span>
      <span class="form-value">${contactName}</span>
    </div>
    <div class="form-row">
      <span class="form-label">Email du contact</span>
      <span class="form-value">${contactEmail}</span>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Inscription et Paiement</div>
    <div class="form-row">
      <span class="form-label">Type d'inscription</span>
      <span class="form-value">Partenaire international</span>
    </div>
    <div class="form-row">
      <span class="form-label">Plan sélectionné</span>
      <span class="form-value ${subscriptionStatus === 'approved' ? 'badge' : ''}">${planLabels[plan] || plan}</span>
    </div>
    <div class="form-row">
      <span class="form-label">Méthode de paiement</span>
      <span class="form-value">${paymentLabels[paymentMethod] || paymentMethod}</span>
    </div>
    <div class="form-row">
      <span class="form-label">Statut d'approbation</span>
      <span class="form-value" style="color: #38a169; font-weight: bold;">Approuvé par l'administration</span>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Conditions d'utilisation</div>
    <p>En acceptant ce contrat, l'entreprise s'engage à :</p>
    <ul>
      <li>Utiliser la plateforme WESd Systems conformément aux conditions générales.</li>
      <li>Respecter la politique de confidentialité des données clients.</li>
      <li>Effectuer les paiements dans les délais impartis.</li>
      <li>Maintenir à jour les informations de l'entreprise sur la plateforme.</li>
    </ul>
  </div>

  <div class="section">
    <div class="section-title">Clause de confidentialité</div>
    <p>Les parties s'engagent à garder confidentielles toutes les informations sensibles échangées dans le cadre de cette relation commerciale, incluant notamment les données clients, le chiffre d'affaires et les stratégies commerciales.</p>
  </div>

  <div class="section">
    <div class="section-title">Signature électronique</div>
    <p>En cliquant sur "J'accepte", vous reconnaissez avoir lu et compris l'intégralité des termes de ce contrat.</p>
    <div style="margin-top: 30px;">
      <p><strong>Signature du représentant légal :</strong></p>
      <div class="signature-line" id="signature-line"></div>
      <p style="text-align: right; font-size: 12px; margin-top: 10px;">Date : ${new Date().toLocaleDateString('fr-FR')}</p>
    </div>
  </div>

  <footer class="footer">
    <p>WESd Systems SARL | Plateforme de gestion commerciale pour petits commerces</p>
    <p>Pour toute question concernant ce contrat, contactez : support@wesdsystems.store</p>
  </footer>
</body>
</html>
  `;
}

/**
 * Prépare les données du contrat pour l'envoi par email
 */
export interface ContractEmailData {
  toEmail: string;
  toName: string;
  businessName: string;
  application: PartnerApplication;
  downloadUrl?: string; // URL du PDF si généré côté serveur
}

/**
 * Construit l'email avec pièce jointe PDF (base64) ou contenu HTML
 */
export function buildContractEmail(data: ContractEmailData) {
  const html = generateContractHtml(data.application);
  
  const subject = `Contrat WESd Systems - ${data.businessName} - Approuvé`;
  
  const text = `Bonjour ${data.toName},\n\nFélicitations ! Votre inscription en tant que partenaire WESd Systems a été approuvée. Vous trouverez ci-joint votre contrat d'utilisation.\n\nCordialement,\nL'équipe WESd Systems`;
  
  return {
    from: `"WESd Systems" <onboarding@wesdsystems.store>`,
    to: data.toEmail,
    subject,
    text,
    html,
  };
}

export default { generateContractHtml, buildContractEmail };