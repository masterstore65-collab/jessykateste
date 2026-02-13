import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { UserCheck, Loader2 } from 'lucide-react';
import type { Enums } from '@/integrations/supabase/types';

type UserRole = Enums<'user_role'>;

const roleLabels: Record<UserRole, string> = {
  admin: 'Administrador',
  encarregada: 'Encarregada',
  costureira: 'Costureira',
  funcionaria_dobra: 'Funcionária Dobra',
  motorista: 'Motorista',
};

export function UsuariosPendentesCard() {
  const queryClient = useQueryClient();
  const [selectedRoles, setSelectedRoles] = useState<Record<string, UserRole | ''>>({});

  const { data: pendingUsers = [], isLoading } = useQuery({
    queryKey: ['pending-users'],
    queryFn: async () => {
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, nome, telefone, codigo')
        .order('created_at', { ascending: false });
      if (profilesError) throw profilesError;

      const { data: roles, error: rolesError } = await supabase
        .from('user_roles')
        .select('user_id');
      if (rolesError) throw rolesError;

      const usersWithRoles = new Set(roles.map(r => r.user_id));
      return profiles.filter(p => !usersWithRoles.has(p.id));
    },
  });

  const assignRole = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: UserRole }) => {
      const { error } = await supabase
        .from('user_roles')
        .insert({ user_id: userId, role });
      if (error) throw error;
    },
    onSuccess: (_, { userId }) => {
      queryClient.invalidateQueries({ queryKey: ['pending-users'] });
      queryClient.invalidateQueries({ queryKey: ['users-with-roles'] });
      setSelectedRoles(prev => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      toast.success('Função atribuída com sucesso!');
    },
    onError: () => toast.error('Erro ao atribuir função'),
  });

  if (isLoading) return null;
  if (pendingUsers.length === 0) return null;

  return (
    <Card className="border-warning bg-warning/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <UserCheck className="h-5 w-5" />
          Usuários Aguardando Liberação ({pendingUsers.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {pendingUsers.map(user => (
          <div
            key={user.id}
            className="flex flex-col gap-2 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-medium">{user.nome}</p>
              <p className="text-xs text-muted-foreground">
                {user.telefone || user.codigo || 'Sem info adicional'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={selectedRoles[user.id] || ''}
                onValueChange={(v) => setSelectedRoles(prev => ({ ...prev, [user.id]: v as UserRole }))}
              >
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Selecione função" />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(roleLabels) as UserRole[]).map(role => (
                    <SelectItem key={role} value={role}>
                      {roleLabels[role]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                disabled={!selectedRoles[user.id] || assignRole.isPending}
                onClick={() => {
                  const role = selectedRoles[user.id];
                  if (role) assignRole.mutate({ userId: user.id, role });
                }}
              >
                {assignRole.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Liberar'
                )}
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
