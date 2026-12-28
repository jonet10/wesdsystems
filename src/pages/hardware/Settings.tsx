import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { WhatsAppSessionConnect } from "@/components/settings/WhatsAppSessionConnect";
import { AccountSecuritySettings } from "@/components/settings/AccountSecuritySettings";
import { SubscriptionDashboard } from "@/components/subscription/SubscriptionDashboard";
import { SubscriptionPaymentCard } from "@/components/dashboard/SubscriptionPaymentCard";

export default function HardwareSettings() {
  const { profile } = useAuth();
  return (
    <DashboardLayout role="salon_admin" title="Quincaillerie" subtitle="Paramètres de l'entreprise">
      <div className="space-y-6 max-w-4xl">
        <WhatsAppSessionConnect
          businessId={profile?.business_id}
          title="WhatsApp de l'entreprise"
          description="Connectez le numéro WhatsApp de cette quincaillerie pour envoyer les reçus et notifications depuis votre propre numéro (session dédiée)."
        />
        <AccountSecuritySettings />
        <SubscriptionPaymentCard />
        <SubscriptionDashboard />
      </div>
    </DashboardLayout>
  );
}
