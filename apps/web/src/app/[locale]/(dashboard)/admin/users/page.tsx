"use client";

/**
 * Admin Users Management Page
 *
 * Lists the staff accounts: add one, change one (its role too), reset a password, delete.
 */

import { Pencil, Trash2, UserCog, Users, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { ResetPasswordDialog } from "@/components/reset-password-dialog";
import { DataTable } from "@/components/shared/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { UserFormDialog } from "@/components/users/user-form-dialog";
import { useUsers, useDeleteUser, type User } from "@/hooks";
import { useErrorToast } from "@/hooks/use-error-toast";
import { useToast } from "@/hooks/use-toast";
import { useUserProfile } from "@/hooks/use-user-profile";
import { STAFF_LIST_LIMIT } from "@/hooks/use-users";


function getRoleBadgeVariant(
  role: string
): "default" | "secondary" | "outline" {
  // Red is kept for deleting and errors (docs/DESIGN.md), so the admin is the filled badge
  switch (role) {
    case "ADMIN":
    case "SUPERVISOR":
      return "default";
    case "TEACHER":
      return "secondary";
    case "EXAMINER":
      return "outline";
    default:
      return "secondary";
  }
}

export default function AdminUsersPage() {
  const t = useTranslations("Admin");
  const tRoles = useTranslations("Roles");
  // (every staff account: a mosque has far fewer than the largest page)
  const { data, isLoading } = useUsers({ limit: STAFF_LIST_LIMIT });
  const { data: me } = useUserProfile();
  const showError = useErrorToast();
  const users = data?.data || [];
  const { toast } = useToast();

  // Dialog state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [resetPasswordDialogOpen, setResetPasswordDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const handleEditClick = (user: User) => {
    setSelectedUser(user);
    setEditDialogOpen(true);
  };

  const handleDeleteClick = (user: User) => {
    setSelectedUser(user);
    setDeleteDialogOpen(true);
  };

      // Delete User Logic
    const deleteUserMutation = useDeleteUser();
    const handleConfirmDelete = async () => {
      if (!selectedUser) return;
      try {
        await deleteUserMutation.mutateAsync(selectedUser.id);
        setDeleteDialogOpen(false);
        toast({ title: t("userDeleted"), description: t("deleteSuccess") });
      } catch (error) {
        showError(error);
      }
    };
  
    return (
      <div className="p-4 md:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <UserCog className="h-6 w-6" />
              {t("usersManagement")}
            </h1>
            <p className="text-muted-foreground">{t("usersDesc")}</p>
          </div>
          <UserFormDialog />
        </div>
  
        {/* Users Table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              {t("usersManagement")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable
              data={users}
              isLoading={isLoading}
              emptyState={{
                icon: Users,
                title: t("noUsers"),
              }}
              columns={[
                {
                  header: t("name"),
                  accessorKey: "fullName",
                  className: "font-medium",
                },
                {
                  header: t("email"),
                  accessorKey: "email",
                  className: "text-muted-foreground",
                },
                {
                  header: t("role"),
                  cell: (user) => (
                    <Badge variant={getRoleBadgeVariant(user.role)}>
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {tRoles(user.role as any)}
                    </Badge>
                  ),
                },
                {
                  header: t("actions"),
                  className: "w-[140px]",
                  cell: (user) => (
                    <div className="flex items-center gap-2">
                      {/* Edit Button */}
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => handleEditClick(user)}
                        title={t("editUser")}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>

                      {/* Reset Password Button */}
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          setSelectedUser(user);
                          setResetPasswordDialogOpen(true);
                        }}
                        title={t("resetPassword")}
                      >
                        <Lock className="h-4 w-4" />
                      </Button>

                      {/* Delete Button (not on the admin's own account) */}
                      {user.id !== me?.id && (
                      <Button
                        variant="outline"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleDeleteClick(user)}
                        title={t("deleteUser")}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </CardContent>
        </Card>
  
        {/* Edit User Dialog */}
        <UserFormDialog
          open={editDialogOpen}
          user={selectedUser}
          onOpenChange={setEditDialogOpen}
        />

        {/* Reset Password Dialog */}
        <ResetPasswordDialog
          open={resetPasswordDialogOpen}
          user={selectedUser}
          onOpenChange={setResetPasswordDialogOpen}
        />
  
        {/* Delete Confirmation Dialog */}
        <ConfirmationDialog
          open={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
          title={t("deleteUser")}
          description={t("deleteConfirmation", { name: selectedUser?.fullName || "" })}
          variant="destructive"
          icon={<Trash2 className="h-5 w-5" />}
          isPending={deleteUserMutation.isPending}
          onConfirm={handleConfirmDelete}
          confirmLabel={t("deleteUser")}
        />
      </div>
    );
  }

