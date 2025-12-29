import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { toast } from 'sonner';
import { Pencil, Users, Search, UserMinus, MapPin, ChevronDown, ChevronRight } from 'lucide-react';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';
import type { Tables, Enums } from '@/integrations/supabase/types';

type Profile = Tables<'profiles'>;
type UserRole = Enums<'user_role'>;
type Bairro = Tables<'bairros'>;

interface UserWithRole extends Profile {
  role?: UserRole | null;
  bairro?: Bairro | null;
}

const roleLabels: Record<UserRole, string> = {
  admin: 'Administrador',
  encarregada: 'Encarregada',
  costureira: 'Costureira',
  funcionaria_dobra: 'Funcionária Dobra',
  motorista: 'Motorista',
};

const extractBairroFromEndereco = (endereco?: string | null) => {
  if (!endereco) return null;
  const parts = endereco
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  // Formato típico: "Rua..., número, Bairro, Cidade - UF, CEP"
  if (parts.length >= 3) return parts[2];
  return null;
};

export function UsuariosTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserWithRole | null>(null);
  const [formData, setFormData] = useState({
    codigo: '',
    telefone: '',
    pix_chave: '',
    endereco: '',
    bairro_id: '',
    role: '' as UserRole | '',
  });

  // Busca bairros cadastrados
  const { data: bairros } = useQuery({
    queryKey: ['bairros'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bairros')
        .select('*')
        .eq('ativo', true)
        .order('nome');
      if (error) throw error;
      return data as Bairro[];
    },
  });

  const { data: users, isLoading } = useQuery({
    queryKey: ['users-with-roles'],
    queryFn: async () => {
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .order('nome');
      if (profilesError) throw profilesError;

      const { data: roles, error: rolesError } = await supabase
        .from('user_roles')
        .select('*');
      if (rolesError) throw rolesError;

      const { data: bairrosData, error: bairrosError } = await supabase
        .from('bairros')
        .select('*');
      if (bairrosError) throw bairrosError;

      return profiles.map((profile) => ({
        ...profile,
        role: roles.find((r) => r.user_id === profile.id)?.role || null,
        bairro: bairrosData.find((b) => b.id === (profile as any).bairro_id) || null,
      })) as UserWithRole[];
    },
  });

  const filteredUsers = useMemo(() => {
    if (!users) return [];
    if (!searchTerm) return users;
    const term = searchTerm.toLowerCase();
    return users.filter(u => 
      u.nome.toLowerCase().includes(term) || 
      u.codigo?.toLowerCase().includes(term) ||
      (u.role && roleLabels[u.role].toLowerCase().includes(term)) ||
      (u.bairro && u.bairro.nome.toLowerCase().includes(term)) ||
      (!!extractBairroFromEndereco(u.endereco) && extractBairroFromEndereco(u.endereco)!.toLowerCase().includes(term))
    );
  }, [users, searchTerm]);

  // Agrupa usuários por bairro cadastrado
  const groupedUsers = useMemo(() => {
    const groups: Record<string, { bairroId: string | null; users: UserWithRole[] }> = {};
    
    filteredUsers.forEach(user => {
      const bairroNome = user.bairro?.nome || extractBairroFromEndereco(user.endereco) || 'Sem bairro';
      const bairroId = user.bairro?.id || null;
      
      if (!groups[bairroNome]) {
        groups[bairroNome] = { bairroId, users: [] };
      }
      groups[bairroNome].users.push(user);
    });
    
    // Ordena os bairros, colocando "Sem bairro" por último
    const sortedKeys = Object.keys(groups).sort((a, b) => {
      if (a === 'Sem bairro') return 1;
      if (b === 'Sem bairro') return -1;
      return a.localeCompare(b);
    });
    
    return sortedKeys.map(key => ({ 
      location: key, 
      bairroId: groups[key].bairroId,
      users: groups[key].users 
    }));
  }, [filteredUsers]);

  const toggleGroup = (location: string) => {
    setOpenGroups(prev => {
      const next = new Set(prev);
      if (next.has(location)) {
        next.delete(location);
      } else {
        next.add(location);
      }
      return next;
    });
  };

  const updateProfileMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: typeof formData }) => {
      let bairroIdToSave = data.bairro_id || null;

      // Se não selecionou bairro manualmente mas tem endereço, extrair e criar/associar
      if (!bairroIdToSave && data.endereco) {
        const extractedBairro = extractBairroFromEndereco(data.endereco);
        if (extractedBairro) {
          // Verificar se já existe
          const { data: existingBairro } = await supabase
            .from('bairros')
            .select('id')
            .ilike('nome', extractedBairro.trim())
            .maybeSingle();

          if (existingBairro) {
            bairroIdToSave = existingBairro.id;
          } else {
            // Criar novo bairro
            const { data: newBairro, error: insertError } = await supabase
              .from('bairros')
              .insert({ nome: extractedBairro.trim(), ativo: true })
              .select('id')
              .single();
            if (insertError) {
              console.error('Erro ao criar bairro:', insertError);
            } else if (newBairro) {
              bairroIdToSave = newBairro.id;
            }
          }
        }
      }

      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          codigo: data.codigo || null,
          telefone: data.telefone || null,
          pix_chave: data.pix_chave || null,
          endereco: data.endereco || null,
          bairro_id: bairroIdToSave,
        } as any)
        .eq('id', id);
      if (profileError) throw profileError;

      if (data.role) {
        const { data: existingRole } = await supabase
          .from('user_roles')
          .select('id')
          .eq('user_id', id)
          .maybeSingle();

        if (existingRole) {
          const { error: roleError } = await supabase
            .from('user_roles')
            .update({ role: data.role })
            .eq('user_id', id);
          if (roleError) throw roleError;
        } else {
          const { error: roleError } = await supabase
            .from('user_roles')
            .insert({ user_id: id, role: data.role });
          if (roleError) throw roleError;
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-with-roles'] });
      queryClient.invalidateQueries({ queryKey: ['bairros'] });
      toast.success('Usuário atualizado!');
      resetForm();
    },
    onError: () => toast.error('Erro ao atualizar usuário'),
  });

  const removeRoleMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase
        .from('user_roles')
        .delete()
        .eq('user_id', userId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-with-roles'] });
      toast.success('Função removida do usuário!');
    },
    onError: () => toast.error('Erro ao remover função'),
  });

  const resetForm = () => {
    setFormData({ codigo: '', telefone: '', pix_chave: '', endereco: '', bairro_id: '', role: '' });
    setEditingUser(null);
    setIsDialogOpen(false);
  };

  const handleEdit = (user: UserWithRole) => {
    setEditingUser(user);
    setFormData({
      codigo: user.codigo || '',
      telefone: user.telefone || '',
      pix_chave: user.pix_chave || '',
      endereco: user.endereco || '',
      bairro_id: (user as any).bairro_id || '',
      role: user.role || '',
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    updateProfileMutation.mutate({ id: editingUser.id, data: formData });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          Usuários
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar usuário por nome, código, função ou bairro..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Usuários são criados automaticamente quando fazem login. Você pode editar suas informações e atribuir bairros cadastrados.
        </p>
        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : groupedUsers.length === 0 ? (
          <p className="text-muted-foreground">
            {searchTerm ? 'Nenhum usuário encontrado.' : 'Nenhum usuário cadastrado.'}
          </p>
        ) : (
          <div className="space-y-2">
            {groupedUsers.map(({ location, users: groupUsers }) => (
              <Collapsible
                key={location}
                open={openGroups.has(location)}
                onOpenChange={() => toggleGroup(location)}
              >
                <CollapsibleTrigger asChild>
                  <Button
                    variant="ghost"
                    className="w-full justify-between px-3 py-2 h-auto font-medium hover:bg-muted/50"
                  >
                    <span className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      {location}
                      <span className="text-xs text-muted-foreground font-normal">
                        ({groupUsers.length} {groupUsers.length === 1 ? 'usuário' : 'usuários'})
                      </span>
                    </span>
                    {openGroups.has(location) ? (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    )}
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="border rounded-md mt-1 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Nome</TableHead>
                          <TableHead>Código</TableHead>
                          <TableHead>Telefone</TableHead>
                          <TableHead className="hidden md:table-cell">Endereço</TableHead>
                          <TableHead>Função</TableHead>
                          <TableHead className="w-[100px]">Ações</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {groupUsers.map((user) => (
                          <TableRow key={user.id}>
                            <TableCell className="font-medium">{user.nome}</TableCell>
                            <TableCell>{user.codigo || '-'}</TableCell>
                            <TableCell>{user.telefone || '-'}</TableCell>
                            <TableCell className="hidden md:table-cell max-w-[200px] truncate" title={user.endereco || ''}>
                              {user.endereco ? (
                                <span className="flex items-center gap-1">
                                  <MapPin className="h-3 w-3 shrink-0 text-muted-foreground" />
                                  <span className="truncate">{user.endereco}</span>
                                </span>
                              ) : '-'}
                            </TableCell>
                            <TableCell>
                              {user.role ? (
                                <span className="rounded bg-primary/10 px-2 py-1 text-sm text-primary">
                                  {roleLabels[user.role]}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">Sem função</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1">
                                <Button variant="ghost" size="icon" onClick={() => handleEdit(user)}>
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                {user.role && (
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                                        <UserMinus className="h-4 w-4" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Remover função</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          Tem certeza que deseja remover a função "{roleLabels[user.role]}" do usuário "{user.nome}"?
                                          O usuário continuará existindo mas sem permissões no sistema.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                        <AlertDialogAction 
                                          onClick={() => removeRoleMutation.mutate(user.id)}
                                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                        >
                                          Remover Função
                                        </AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            ))}
          </div>
        )}

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Usuário: {editingUser?.nome}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="bairro_id">Bairro</Label>
                <Select
                  value={formData.bairro_id}
                  onValueChange={(value) => setFormData({ ...formData, bairro_id: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o bairro" />
                  </SelectTrigger>
                  <SelectContent>
                    {bairros?.map((bairro) => (
                      <SelectItem key={bairro.id} value={bairro.id}>
                        {bairro.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Cadastre bairros na aba "Bairros" para poder atribuí-los aos usuários.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="codigo">Código</Label>
                <Input
                  id="codigo"
                  value={formData.codigo}
                  onChange={(e) => setFormData({ ...formData, codigo: e.target.value })}
                  placeholder="Código do funcionário"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="telefone">Telefone</Label>
                <Input
                  id="telefone"
                  value={formData.telefone}
                  onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                  placeholder="(00) 00000-0000"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pix_chave">Chave PIX</Label>
                <Input
                  id="pix_chave"
                  value={formData.pix_chave}
                  onChange={(e) => setFormData({ ...formData, pix_chave: e.target.value })}
                  placeholder="Chave PIX"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="endereco">Endereço</Label>
                <AddressAutocomplete
                  value={formData.endereco}
                  onChange={(value) => setFormData({ ...formData, endereco: value })}
                  placeholder="Digite o endereço..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="role">Função</Label>
                <Select
                  value={formData.role}
                  onValueChange={(value) => setFormData({ ...formData, role: value as UserRole })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a função" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Administrador</SelectItem>
                    <SelectItem value="encarregada">Encarregada</SelectItem>
                    <SelectItem value="costureira">Costureira</SelectItem>
                    <SelectItem value="funcionaria_dobra">Funcionária Dobra</SelectItem>
                    <SelectItem value="motorista">Motorista</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={updateProfileMutation.isPending}>
                  Salvar
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
