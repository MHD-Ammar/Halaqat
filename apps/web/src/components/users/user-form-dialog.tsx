"use client";

/**
 * Adding a staff account and changing one: one form. Adding also sets the
 * first password; a password is reset later from the users list.
 */

import { STAFF_ROLES, type StaffRole } from "@halaqat/types";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateUser } from "@/hooks/use-create-user";
import { useToast } from "@/hooks/use-toast";
import { useUpdateUser, type User } from "@/hooks/use-users";
import { getApiErrorMessage } from "@/lib/api-error";
import { PHONE_PATTERN } from "@/lib/phone";

type UserFormDialogProps =
  | { user?: undefined; children?: React.ReactNode; open?: undefined; onOpenChange?: undefined }
  | { user: User | null; open: boolean; onOpenChange: (open: boolean) => void; children?: undefined };

function isStaffRole(role: string | undefined): role is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(role ?? "");
}

export function UserFormDialog(props: UserFormDialogProps) {
  const editing = props.user !== undefined;
  const t = useTranslations("Admin");
  const tCommon = useTranslations("Common");
  const tAuth = useTranslations("Auth");
  const tRoles = useTranslations("Roles");
  const tErr = useTranslations("ApiErrors");
  const { toast } = useToast();

  const [ownOpen, setOwnOpen] = useState(false);
  const open = editing ? props.open : ownOpen;
  const setOpen = editing ? props.onOpenChange : setOwnOpen;

  const schema = z.object({
    fullName: z.string().trim().min(2, t("nameMinLength")),
    email: z.string().trim().email(tAuth("validEmail")),
    phoneNumber: z.string().min(10, t("phoneMinLength")).regex(PHONE_PATTERN, t("phoneInvalid")),
    // (the first password is set when adding; a password is reset from the list)
    password: editing ? z.string().optional() : z.string().min(6, tAuth("passwordMinLength")),
    role: z.enum(STAFF_ROLES, { message: t("selectRole") }),
  });
  type FormData = z.infer<typeof schema>;
  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: "", email: "", phoneNumber: "", password: "", role: undefined },
  });

  useEffect(() => {
    if (!open) return;
    const user = editing ? props.user : null;
    form.reset({
      fullName: user?.fullName ?? "",
      email: user?.email ?? "",
      phoneNumber: user?.phoneNumber ?? "",
      password: "",
      role: isStaffRole(user?.role) ? user.role : (undefined as unknown as StaffRole),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once each time the form opens
  }, [open, editing ? props.user?.id : null]);

  const create = useCreateUser();
  const update = useUpdateUser();
  const saving = create.isPending || update.isPending;

  const onSubmit = async (data: FormData) => {
    try {
      if (editing) {
        if (!props.user) return;
        await update.mutateAsync({
          id: props.user.id,
          fullName: data.fullName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          role: data.role,
        });
        toast({ title: tCommon("success"), description: t("userUpdated") });
      } else {
        await create.mutateAsync({
          fullName: data.fullName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          password: data.password ?? "",
          role: data.role,
        });
        toast({ title: t("userCreated"), description: t("userCreatedDescription", { name: data.fullName }) });
      }
      setOpen(false);
    } catch (error) {
      toast({
        variant: "destructive",
        title: editing ? tCommon("error") : t("createFailed"),
        description: getApiErrorMessage(error, tErr),
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && setOpen(next)}>
      {!editing && (
        <DialogTrigger asChild>
          {props.children ?? (
            <Button>
              <UserPlus className="h-4 w-4 me-2" />
              {t("addUser")}
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>{editing ? t("editUser") : t("addNewUser")}</DialogTitle>
          <DialogDescription>{editing ? t("editUserDesc") : t("createUserDescription")}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("name")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("namePlaceholder")} disabled={saving} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("email")}</FormLabel>
                  <FormControl>
                    <Input type="email" dir="ltr" placeholder={t("emailPlaceholder")} disabled={saving} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phoneNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("phone")}</FormLabel>
                  <FormControl>
                    <PhoneInput placeholder={t("phonePlaceholder")} disabled={saving} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!editing && (
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("password")}</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="new-password" placeholder={t("passwordPlaceholder")} disabled={saving} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("role")}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value} disabled={saving}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t("selectRole")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {STAFF_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {tRoles(role)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
                {editing ? (saving ? tCommon("saving") : tCommon("save")) : saving ? t("creating") : t("addUser")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
