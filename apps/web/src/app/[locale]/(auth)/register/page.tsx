/**
 * Register Page
 *
 * User registration with react-hook-form and zod validation.
 */

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Cookies from "js-cookie";
import { Ticket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Link, useRouter } from "@/i18n/routing"; // Use locale-aware Link and router
import { TOKEN_COOKIE_NAME } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/api-error";
import { forgetKeptPages } from "@/lib/pwa";
import { authService } from "@/services/auth.service";

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const t = useTranslations("Register");
  const tCommon = useTranslations("Common");
  const tAuth = useTranslations("Auth");
  const tErrors = useTranslations("ApiErrors");

  // Define schema inside component to use translations
  const registerSchema = z.object({
    fullName: z.string().min(2, tAuth("validEmail")), // reusing validEmail generic error or simple min length
    email: z.string().email(tAuth("validEmail")),
    phoneNumber: z
      .string()
      .min(10, tCommon("phone") + " invalid")
      .regex(/^[0-9+\-\s()]+$/, tCommon("phone") + " invalid"),
    password: z.string().min(6, tAuth("passwordMinLength")),
    inviteCode: z.string().length(6, t("inviteCodeRequired")),
  });

  type RegisterFormData = z.infer<typeof registerSchema>;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phoneNumber: "",
      password: "",
      inviteCode: "",
    },
  });

  const onSubmit = async (data: RegisterFormData) => {
    setIsLoading(true);

    try {
      // Register the user - now returns accessToken for auto-login
      const { accessToken, user } = await authService.register(data);

      // Save the token for immediate authentication
      // (screens an earlier person on this phone kept go, whoever signs in now)
      void forgetKeptPages();
      Cookies.set(TOKEN_COOKIE_NAME, accessToken, {
        expires: 7, // 7 days
        secure: window.location.protocol === "https:",
        sameSite: "lax",
      });

      toast({
        title: tCommon("success"),
        description: tAuth("loginSuccessDescription"),
      });

      // Redirect based on role:
      // Teachers go to setup wizard, others go to overview
      if (user.role === "TEACHER") {
        router.push("/setup/welcome");
      } else {
        router.push("/overview");
      }
    } catch (error: unknown) {
      const message = getApiErrorMessage(error, tErrors);

      toast({
        variant: "destructive",
        title: tCommon("error"),
        description: message,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="shadow-xl">
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl text-center">{t("title")}</CardTitle>
        <CardDescription className="text-center">
          {t("subtitle")}
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="space-y-4">
          {/* Full Name Field */}
          <div className="space-y-2">
            <label htmlFor="fullName" className="text-sm font-medium">
              {tCommon("name")}
            </label>
            <Input
              id="fullName"
              type="text"
              autoComplete="name"
              placeholder={t("namePlaceholder")}
              disabled={isLoading}
              {...register("fullName")}
            />
            {errors.fullName && (
              <p className="text-sm text-destructive">
                {errors.fullName.message}
              </p>
            )}
          </div>

          {/* Email Field */}
          <div className="space-y-2">
            <label htmlFor="email" className="text-sm font-medium">
              {tCommon("email")}
            </label>
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder={tAuth("emailPlaceholder")}
              disabled={isLoading}
              {...register("email")}
            />
            {errors.email && (
              <p className="text-sm text-destructive">{errors.email.message}</p>
            )}
          </div>

          {/* Phone Number Field (Required) */}
          <div className="space-y-2">
            <label htmlFor="phoneNumber" className="text-sm font-medium">
              {tCommon("phone")}
            </label>
            <Input
              id="phoneNumber"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="+966 50 123 4567"
              disabled={isLoading}
              {...register("phoneNumber", {
                onChange: (e) => {
                  // Filter non-phone characters
                  e.target.value = e.target.value.replace(/[^0-9+\-\s()]/g, "");
                },
              })}
            />
            {errors.phoneNumber && (
              <p className="text-sm text-destructive">
                {errors.phoneNumber.message}
              </p>
            )}
          </div>

          {/* Password Field */}
          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium">
              {tCommon("password")}
            </label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder={tAuth("passwordPlaceholder")}
              disabled={isLoading}
              {...register("password")}
            />
            {errors.password && (
              <p className="text-sm text-destructive">
                {errors.password.message}
              </p>
            )}
          </div>

          {/* Invite Code Field */}
          <div className="space-y-2">
            <label
              htmlFor="inviteCode"
              className="text-sm font-medium flex items-center gap-2"
            >
              <Ticket className="h-4 w-4" />
              {t("inviteCode")}
            </label>
            <Input
              id="inviteCode"
              type="text"
              maxLength={6}
              placeholder="111111"
              className="font-mono text-center tracking-widest text-lg"
              disabled={isLoading}
              {...register("inviteCode")}
            />
            {errors.inviteCode && (
              <p className="text-sm text-destructive">
                {errors.inviteCode.message}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {t("inviteCodeHint")}
            </p>
          </div>

          {/* Submit Button */}
          <Button
            type="submit"
            className="w-full"
            size="lg"
            busy={isLoading}
          >
            {isLoading ? tCommon("loading") : tCommon("create")}
          </Button>
        </CardContent>
      </form>
      <CardFooter className="flex flex-col gap-4">
        <div className="text-sm text-center text-muted-foreground">
          {t("alreadyHaveAccount")}{" "}
          <Link
            href="/login"
            className="text-primary hover:underline font-medium"
          >
            {tAuth("signIn")}
          </Link>
        </div>
      </CardFooter>
    </Card>
  );
}
