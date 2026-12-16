import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDownToLine } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCurrency } from "@/contexts/CurrencyContext";
import { partnerPortalService } from "@/modules/partner/services/partnerPortalService";
import { payoutMethodLabel, payoutStatusLabel } from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";
import { toast } from "sonner";

const payoutSchema = z.object({
  requested_amount: z.coerce.number().positive("Le montant doit être supérieur à 0"),
  payout_method: z.enum(["moncash", "natcash", "bank_transfer", "cash", "paypal", "wise"]),
  account_info: z.string().min(4, "Indiquez le numéro MonCash/NatCash ou RIB"),
  note: z.string().optional(),
});

type PayoutFormValues = z.infer<typeof payoutSchema>;

export default function PartnerPayoutsPage() {
  const { format } = useCurrency();
  const { partner, wallet, payouts, isApproved, isSuspended, refresh } = usePartnerData();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<PayoutFormValues>({
    resolver: zodResolver(payoutSchema),
    defaultValues: {
      requested_amount: 0,
      payout_method: (partner?.payout_method as any) || "moncash",
      account_info: partner?.moncash_number || partner?.natcash_number || "",
      note: "",
    },
  });

  useEffect(() => {
    if (!partner) return;
    form.reset({
      requested_amount: 0,
      payout_method: (partner.payout_method as any) || "moncash",
      account_info: partner.moncash_number || partner.natcash_number || "",
      note: "",
    });
  }, [partner, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    if (!isApproved || isSuspended) {
      return toast.error("Votre compte partenaire ne peut pas demander de retrait.");
    }
    if ((wallet?.available_balance || 0) < values.requested_amount) {
      return toast.error("Solde disponible insuffisant.");
    }

    setSubmitting(true);
    try {
      await partnerPortalService.requestPayout(
        values.requested_amount,
        values.payout_method,
        { account: values.account_info },
        values.note
      );
      toast.success("Demande de retrait envoyée pour validation administrative.");
      form.reset({ requested_amount: 0, payout_method: values.payout_method, account_info: values.account_info, note: "" });
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || "Impossible de soumettre la demande de retrait.");
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <ArrowDownToLine className="h-5 w-5 text-primary" />
            Demander un retrait
          </CardTitle>
          <CardDescription className="text-xs">
            Solde disponible : <strong className="text-emerald-600">{format(wallet?.available_balance || 0)}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Montant à retirer *</Label>
              <Input type="number" step="0.01" {...form.register("requested_amount")} />
              {form.formState.errors.requested_amount && (
                <p className="text-xs text-destructive">{form.formState.errors.requested_amount.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Méthode de retrait *</Label>
              <select
                {...form.register("payout_method")}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="moncash">MonCash</option>
                <option value="natcash">NatCash</option>
                <option value="bank_transfer">Virement bancaire</option>
                <option value="paypal">PayPal</option>
                <option value="wise">Wise</option>
                <option value="cash">Espèces (Bureau)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Numéro / Compte bénéficiaire *</Label>
              <Input placeholder="+509 37 00 00 00 ou IBAN" {...form.register("account_info")} />
              {form.formState.errors.account_info && (
                <p className="text-xs text-destructive">{form.formState.errors.account_info.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Note (Optionnel)</Label>
              <Textarea rows={3} {...form.register("note")} />
            </div>

            <Button type="submit" disabled={submitting || !isApproved || isSuspended} className="w-full font-bold">
              {submitting ? "Envoi..." : "Soumettre la demande"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-2 border-border/60">
        <CardHeader>
          <CardTitle className="text-base font-bold">Historique des retraits ({payouts.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Montant</TableHead>
                <TableHead>Méthode</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payouts.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="text-xs">{new Date(p.requested_at).toLocaleDateString()}</TableCell>
                  <TableCell className="font-bold">{format(p.requested_amount)}</TableCell>
                  <TableCell className="text-xs">{payoutMethodLabel(p.payout_method)}</TableCell>
                  <TableCell>
                    <Badge variant={p.status === "paid" ? "default" : p.status === "rejected" ? "destructive" : "secondary"}>
                      {payoutStatusLabel(p.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{p.note || "—"}</TableCell>
                </TableRow>
              ))}
              {payouts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground text-sm">
                    Aucune demande de retrait effectuée.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
