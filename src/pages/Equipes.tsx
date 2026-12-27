import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Users, Plus, Trash2, UserPlus, Pencil } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { CadastrarFuncionarioCard } from '@/components/equipes/CadastrarFuncionarioCard';
import { EditarFuncionarioDialog } from '@/components/equipes/EditarFuncionarioDialog';

export default function Equipes() {
  const { user, role, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [selectedEncarregada, setSelectedEncarregada] = useState<string>('');
  const [selectedMembro, setSelectedMembro] = useState<string>('');
  const [editingFuncionario, setEditingFuncionario] = useState<any>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  // Buscar encarregadas
  const { data: encarregadas = [], isLoading: loadingEncarregadas } = useQuery({
    queryKey: ['encarregadas'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'encarregada');
      
      if (error) throw error;
      
      if (!data || data.length === 0) return [];
      
      const userIds = data.map(d => d.user_id);
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, nome')
        .in('id', userIds);
      
      if (profilesError) throw profilesError;
      return profiles || [];
    },
    enabled: role === 'admin'
  });

  // Para encarregada, usar seu próprio ID
  const encarregadaId = role === 'admin' ? selectedEncarregada : user?.id;

  // Buscar membros da equipe selecionada
  const { data: membrosEquipe = [], isLoading: loadingMembros } = useQuery({
    queryKey: ['equipe-membros', encarregadaId],
    queryFn: async () => {
      if (!encarregadaId) return [];
      
      const { data, error } = await supabase
        .from('equipes')
        .select('id, membro_id')
        .eq('encarregada_id', encarregadaId);
      
      if (error) throw error;
      
      if (!data || data.length === 0) return [];
      
      const membroIds = data.map(d => d.membro_id);
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, nome, codigo, telefone, pix_chave, endereco, bairro_id')
        .in('id', membroIds);
      
      if (profilesError) throw profilesError;

      const { data: roles, error: rolesError } = await supabase
        .from('user_roles')
        .select('user_id, role')
        .in('user_id', membroIds);
      
      if (rolesError) throw rolesError;
      
      return data.map(eq => {
        const profile = profiles?.find(p => p.id === eq.membro_id);
        const roleData = roles?.find(r => r.user_id === eq.membro_id);
        return {
          equipeId: eq.id,
          membroId: eq.membro_id,
          nome: profile?.nome || 'Desconhecido',
          codigo: profile?.codigo,
          telefone: profile?.telefone,
          pix_chave: profile?.pix_chave,
          endereco: profile?.endereco,
          bairro_id: profile?.bairro_id,
          role: roleData?.role || null,
        };
      });
    },
    enabled: !!encarregadaId
  });

  // Buscar funcionários disponíveis (costureiras e funcionárias de dobra que não estão em nenhuma equipe)
  const { data: funcionariosDisponiveis = [] } = useQuery({
    queryKey: ['funcionarios-disponiveis', encarregadaId],
    queryFn: async () => {
      // Buscar costureiras e funcionárias de dobra
      const { data: roles, error: rolesError } = await supabase
        .from('user_roles')
        .select('user_id, role')
        .in('role', ['costureira', 'funcionaria_dobra']);
      
      if (rolesError) throw rolesError;
      if (!roles || roles.length === 0) return [];

      // Buscar quem já está em alguma equipe
      const { data: jaEmEquipe, error: equipeError } = await supabase
        .from('equipes')
        .select('membro_id');
      
      if (equipeError) throw equipeError;
      
      const idsEmEquipe = new Set(jaEmEquipe?.map(e => e.membro_id) || []);
      const idsDisponiveis = roles
        .filter(r => !idsEmEquipe.has(r.user_id))
        .map(r => r.user_id);
      
      if (idsDisponiveis.length === 0) return [];

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, nome')
        .in('id', idsDisponiveis);
      
      if (profilesError) throw profilesError;
      
      return profiles?.map(p => ({
        id: p.id,
        nome: p.nome,
        role: roles.find(r => r.user_id === p.id)?.role
      })) || [];
    },
    enabled: !!encarregadaId
  });

  // Adicionar membro à equipe
  const addMembro = useMutation({
    mutationFn: async (membroId: string) => {
      const { error } = await supabase
        .from('equipes')
        .insert({
          encarregada_id: encarregadaId,
          membro_id: membroId
        });
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['equipe-membros'] });
      queryClient.invalidateQueries({ queryKey: ['funcionarios-disponiveis'] });
      setSelectedMembro('');
      toast.success('Membro adicionado à equipe!');
    },
    onError: (error: Error) => {
      toast.error('Erro ao adicionar membro: ' + error.message);
    }
  });

  // Remover membro da equipe
  const removeMembro = useMutation({
    mutationFn: async (equipeId: string) => {
      const { error } = await supabase
        .from('equipes')
        .delete()
        .eq('id', equipeId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['equipe-membros'] });
      queryClient.invalidateQueries({ queryKey: ['funcionarios-disponiveis'] });
      toast.success('Membro removido da equipe!');
    },
    onError: (error: Error) => {
      toast.error('Erro ao remover membro: ' + error.message);
    }
  });

  const handleAddMembro = () => {
    if (!selectedMembro) {
      toast.error('Selecione um funcionário');
      return;
    }
    addMembro.mutate(selectedMembro);
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;

  const allowedRoles = ['admin', 'encarregada'];
  if (role && !allowedRoles.includes(role)) return <Navigate to="/" replace />;

  const handleEditFuncionario = (membro: any) => {
    setEditingFuncionario({
      id: membro.membroId,
      nome: membro.nome,
      codigo: membro.codigo,
      telefone: membro.telefone,
      pix_chave: membro.pix_chave,
      endereco: membro.endereco,
      bairro_id: membro.bairro_id,
      role: membro.role,
    });
    setIsEditDialogOpen(true);
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'costureira': return 'Costureira';
      case 'funcionaria_dobra': return 'Funcionária Dobra';
      default: return role;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Equipes" subtitle="Gerenciar funcionários" />
      <main className="container py-6 space-y-6">
        {/* Seleção de encarregada (apenas para admin) */}
        {role === 'admin' && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Selecionar Encarregada
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingEncarregadas ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : encarregadas.length === 0 ? (
                <p className="text-muted-foreground">Nenhuma encarregada cadastrada.</p>
              ) : (
                <Select value={selectedEncarregada} onValueChange={setSelectedEncarregada}>
                  <SelectTrigger className="w-full md:w-[300px]">
                    <SelectValue placeholder="Selecione uma encarregada" />
                  </SelectTrigger>
                  <SelectContent>
                    {encarregadas.map((enc) => (
                      <SelectItem key={enc.id} value={enc.id}>
                        {enc.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </CardContent>
          </Card>
        )}

        {/* Cadastrar novo funcionário */}
        {(role === 'admin' || encarregadaId) && (
          <CadastrarFuncionarioCard encarregadaId={encarregadaId} />
        )}

        {/* Adicionar membro existente */}
        {encarregadaId && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserPlus className="h-5 w-5" />
                Adicionar Membro à Equipe
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col md:flex-row gap-4">
                <Select value={selectedMembro} onValueChange={setSelectedMembro}>
                  <SelectTrigger className="w-full md:w-[300px]">
                    <SelectValue placeholder="Selecione um funcionário" />
                  </SelectTrigger>
                  <SelectContent>
                    {funcionariosDisponiveis.length === 0 ? (
                      <SelectItem value="none" disabled>
                        Nenhum funcionário disponível
                      </SelectItem>
                    ) : (
                      funcionariosDisponiveis.map((func) => (
                        <SelectItem key={func.id} value={func.id}>
                          {func.nome} ({getRoleLabel(func.role || '')})
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <Button 
                  onClick={handleAddMembro} 
                  disabled={!selectedMembro || addMembro.isPending}
                >
                  {addMembro.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Plus className="h-4 w-4 mr-2" />
                  )}
                  Adicionar
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Lista de membros da equipe */}
        {encarregadaId && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Membros da Equipe
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingMembros ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : membrosEquipe.length === 0 ? (
                <p className="text-muted-foreground">Nenhum membro na equipe.</p>
              ) : (
                <div className="space-y-2">
                  {membrosEquipe.map((membro) => (
                    <div 
                      key={membro.equipeId} 
                      className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                    >
                      <div>
                        <span className="font-medium">{membro.nome}</span>
                        {membro.role && (
                          <span className="ml-2 text-xs rounded bg-primary/10 px-2 py-0.5 text-primary">
                            {getRoleLabel(membro.role)}
                          </span>
                        )}
                        {membro.codigo && (
                          <span className="ml-2 text-xs text-muted-foreground">Cód: {membro.codigo}</span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEditFuncionario(membro)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeMembro.mutate(membro.equipeId)}
                          disabled={removeMembro.isPending}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <EditarFuncionarioDialog
          open={isEditDialogOpen}
          onOpenChange={setIsEditDialogOpen}
          funcionario={editingFuncionario}
        />
      </main>
    </div>
  );
}
