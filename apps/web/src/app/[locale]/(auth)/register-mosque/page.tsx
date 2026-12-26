/**
 * Register Mosque Page
 *
 * A mosque asks to join, with its first admin. The request waits for the
 * platform owner's approval; the admin logs in once it is approved.
 */

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSubmitMosqueRequest } from "@/hooks/use-mosque-requests";
import { useToast } from "@/hooks/use-toast";
import { Link } from "@/i18n/routing";
import { getApiErrorMessage } from "@/lib/api-error";

export default function RegisterMosquePage() {
  const t = useTranslations("MosqueSignup");
  const tCommon = useTranslations("Common");
  const tErrors = useTranslations("ApiErrors");
  const { toast } = useToast();
  const submit = useSubmitMosqueRequest();
  const [sent, setSent] = useState(false);

  const schema = z.object({
    mosqueName: z.string().trim().min(2, t("errors.mosqueName")).max(100),
    city: z.string().trim().max(100).optional(),
    adminName: z.string().trim().min(2, t("errors.adminName")).max(100),
    email: z.string().trim().email(t("errors.email")),
    phoneNumber: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s()]+$/, t("errors.phone"))
      .max(20, t("errors.phone")),
    password: z.string().min(8, t("errors.password")).max(100),
    note: z.string().trim().max(500).optional(),
  });
  type FormData = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { mosqueName: "", city: "", adminName: "", email: "", phoneNumber: "", password: "", note: "" },
  });

  const onSubmit = async (data: FormData) => {
    try {
      await submit.mutateAsync({ ...data, city: data.city || undefined, note: data.note || undefined });
      setSent(true);
    } catch (error) {
      toast({ variant: "destructive", title: tCommon("error"), description: getApiErrorMessage(error, tErrors) });
    }
  };

  if (sent) {
    return (
      <Card className="shadow-xl">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <CheckCircle2 className="h-12 w-12 text-primary" />
          <h1 className="text-xl font-semibold">{t("sentTitle")}</h1>
          <p className="text-muted-foreground">{t("sentBody")}</p>
          <Button asChild variant="outline" className="mt-2">
            <Link href="/login">{t("backToLogin")}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const field = (name: keyof FormData, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-2">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      <Input id={name} disabled={submit.isPending} {...props} {...register(name)} />
      {errors[name] && <p className="text-sm text-destructive">{errors[name]?.message}</p>}
    </div>
  );

  return (
    <Card className="shadow-xl">
      <CardHeader className="space-y-1">
        <CardTitle className="text-center text-2xl">{t("title")}</CardTitle>
        <CardDescription className="text-center">{t("subtitle")}</CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="space-y-4">
          {field("mosqueName", t("mosqueName"))}
          {field("city", t("city"))}
          {field("adminName", t("adminName"), { autoComplete: "name" })}
          {field("email", tCommon("email"), { type: "email", inputMode: "email", autoComplete: "email" })}
          {field("phoneNumber", tCommon("phone"), { type: "tel", inputMode: "tel", autoComplete: "tel" })}
          {field("password", tCommon("password"), { type: "password", autoComplete: "new-password" })}
          <div className="space-y-2">
            <label htmlFor="note" className="text-sm font-medium">
              {t("note")}
            </label>
            <Textarea id="note" rows={3} placeholder={t("notePlaceholder")} disabled={submit.isPending} {...register("note")} />
          </div>
          <Button type="submit" className="w-full" size="lg" disabled={submit.isPending}>
            {submit.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t("submit")}
          </Button>
        </CardContent>
      </form>
      <CardFooter className="justify-center text-sm text-muted-foreground">
        {t("haveAccount")}&nbsp;
        <Link href="/login" className="font-medium text-primary hover:underline">
          {t("backToLogin")}
        </Link>
      </CardFooter>
    </Card>
  );
}
