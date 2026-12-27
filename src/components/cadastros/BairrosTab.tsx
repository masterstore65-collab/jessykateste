import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { Plus, Pencil, MapPin, Search, Check, X, Trash2, Users } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';

type Bairro = Tables<'bairros'>;

export function BairrosTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingBairro, setEditingBairro] = useState<Bairro | null>(null);
  const [formData, setFormData] = useState({
    cidade: '',
    nome: '',
    ativo: true,
  });

  const { data: bairros, isLoading } = useQuery({
    queryKey: ['bairros'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bairros')
        .select('*')
        .order('cidade')
        .order('nome');
      if (error) throw error;
      return data as Bairro[];
    },
  });

  const filteredBairros = useMemo(() => {
    if (!bairros) return [];
    if (!searchTerm) return bairros;
    const term = searchTerm.toLowerCase();
    return bairros.filter(
      b =>
        b.nome.toLowerCase().includes(term) ||
        (b.cidade || '').toLowerCase().includes(term)
    );
  }, [bairros, searchTerm]);

  const extractBairroECidadeFromEndereco = (endereco?: string | null) => {
    if (!endereco) return { bairro: null as string | null, cidade: null as string | null };
    const parts = endereco
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    const cidadeUfPart = parts.find((p) => /\s-\s[A-Z]{2}$/.test(p));
    const cidadeUfIdx = cidadeUfPart ? parts.indexOf(cidadeUfPart) : -1;
    const cidade = cidadeUfPart ? cidadeUfPart.replace(/\s-\s[A-Z]{2}$/, '').trim() : null;
    const bairro = cidadeUfIdx >= 1 ? parts[cidadeUfIdx - 1] : parts[2] || null;
    return { bairro, cidade };
  };

  const importFromUsersMutation = useMutation({
    mutationFn: async () => {
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id,endereco')
        .not('endereco', 'is', null);
      if (profilesError) throw profilesError;

      const extracted = (profiles || [])
        .map((p) => {
          const { bairro, cidade } = extractBairroECidadeFromEndereco((p as any).endereco);
          return { id: (p as any).id as string, bairro, cidade };
        })
        .filter((p) => !!p.bairro) as Array<{ id: string; bairro: string; cidade: string | null }>;

      const { data: existingBairros, error: bairrosError } = await supabase
        .from('bairros')
        .select('id,nome,cidade');
      if (bairrosError) throw bairrosError;

      const existingMap = new Map(
        (existingBairros || []).map((b) => [b.nome.trim().toLowerCase(), b])
      );

      const uniqueEntries = Array.from(
        new Map(extracted.map((e) => [e.bairro.trim().toLowerCase(), e])).values()
      );

      const toInsert = uniqueEntries
        .filter((e) => !existingMap.has(e.bairro.trim().toLowerCase()))
        .map((e) => ({ nome: e.bairro.trim(), cidade: e.cidade || 'Não informada', ativo: true }));

      if (toInsert.length > 0) {
        const { error: insertError } = await supabase.from('bairros').insert(toInsert);
        if (insertError) throw insertError;
      }

      // Atualiza cidade em bairros existentes que ainda estão como "Não informada"
      for (const e of uniqueEntries) {
        const ex = existingMap.get(e.bairro.trim().toLowerCase());
        if (ex && e.cidade && (!ex.cidade || ex.cidade === 'Não informada')) {
          await supabase.from('bairros').update({ cidade: e.cidade }).eq('id', ex.id);
        }
      }

      const { data: bairrosAfter, error: bairrosAfterError } = await supabase
        .from('bairros')
        .select('id,nome');
      if (bairrosAfterError) throw bairrosAfterError;

      const mapAfter = new Map(
        (bairrosAfter || []).map((b) => [b.nome.trim().toLowerCase(), b.id])
      );

      let updatedProfiles = 0;
      for (const { id, bairro } of extracted) {
        const bairroId = mapAfter.get(bairro.trim().toLowerCase());
        if (!bairroId) continue;
        const { error: updateError } = await supabase
          .from('profiles')
          .update({ bairro_id: bairroId } as any)
          .eq('id', id);
        if (updateError) throw updateError;
        updatedProfiles += 1;
      }

      return { inserted: toInsert.length, updatedProfiles };
    },
    onSuccess: ({ inserted, updatedProfiles }) => {
      queryClient.invalidateQueries({ queryKey: ['bairros'] });
      queryClient.invalidateQueries({ queryKey: ['users-with-roles'] });
      toast.success(`Importação concluída: ${inserted} bairro(s), ${updatedProfiles} usuário(s) atualizado(s).`);
    },
    onError: () => toast.error('Erro ao importar bairros dos usuários'),
  });

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const { error } = await supabase.from('bairros').insert({
        cidade: data.cidade.trim() || 'Não informada',
        nome: data.nome.trim(),
        ativo: data.ativo,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bairros'] });
      toast.success('Bairro criado com sucesso!');
      resetForm();
    },
    onError: () => toast.error('Erro ao criar bairro'),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: typeof formData }) => {
      const { error } = await supabase
        .from('bairros')
        .update({
          cidade: data.cidade.trim() || 'Não informada',
          nome: data.nome.trim(),
          ativo: data.ativo,
        })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bairros'] });
      toast.success('Bairro atualizado!');
      resetForm();
    },
    onError: () => toast.error('Erro ao atualizar bairro'),
  });

  const bulkUpdateMutation = useMutation({
    mutationFn: async ({ ids, ativo }: { ids: string[]; ativo: boolean }) => {
      const { error } = await supabase
        .from('bairros')
        .update({ ativo })
        .in('id', ids);
      if (error) throw error;
    },
    onSuccess: (_, { ativo }) => {
      queryClient.invalidateQueries({ queryKey: ['bairros'] });
      toast.success(`${selectedIds.size} bairro(s) ${ativo ? 'ativado(s)' : 'desativado(s)'}!`);
      setSelectedIds(new Set());
    },
    onError: () => toast.error('Erro ao atualizar bairros'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('bairros')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bairros'] });
      toast.success('Bairro deletado!');
    },
    onError: () => toast.error('Erro ao deletar bairro. Pode haver dados vinculados.'),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from('bairros')
        .delete()
        .in('id', ids);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bairros'] });
      toast.success(`${selectedIds.size} bairro(s) deletado(s)!`);
      setSelectedIds(new Set());
    },
    onError: () => toast.error('Erro ao deletar bairros. Pode haver dados vinculados.'),
  });

  const resetForm = () => {
    setFormData({ cidade: '', nome: '', ativo: true });
    setEditingBairro(null);
    setIsDialogOpen(false);
  };

  const handleEdit = (bairro: Bairro) => {
    setEditingBairro(bairro);
    setFormData({
      cidade: bairro.cidade || '',
      nome: bairro.nome,
      ativo: bairro.ativo,
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.cidade.trim() || !formData.nome.trim()) {
      toast.error('Cidade e Nome do bairro são obrigatórios');
      return;
    }
    if (editingBairro) {
      updateMutation.mutate({ id: editingBairro.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const toggleSelect = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredBairros.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredBairros.map(b => b.id)));
    }
  };

  const handleBulkActivate = (ativo: boolean) => {
    if (selectedIds.size === 0) {
      toast.error('Selecione pelo menos um bairro');
      return;
    }
    bulkUpdateMutation.mutate({ ids: Array.from(selectedIds), ativo });
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) {
      toast.error('Selecione pelo menos um bairro');
      return;
    }
    bulkDeleteMutation.mutate(Array.from(selectedIds));
  };

  const isAllSelected = filteredBairros.length > 0 && selectedIds.size === filteredBairros.length;
  const isSomeSelected = selectedIds.size > 0;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <MapPin className="h-5 w-5" />
          Cidades & Bairros
        </CardTitle>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => resetForm()}>
              <Plus className="mr-2 h-4 w-4" />
              Novo Bairro
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingBairro ? 'Editar Cidade / Bairro' : 'Novo Bairro por Cidade'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="cidade">Cidade *</Label>
                <Input
                  id="cidade"
                  value={formData.cidade}
                  onChange={(e) => setFormData({ ...formData, cidade: e.target.value })}
                  placeholder="Ex: Araraquara, Matão, Américo..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nome">Bairro *</Label>
                <Input
                  id="nome"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  placeholder="Nome do bairro"
                />
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="ativo"
                  checked={formData.ativo}
                  onCheckedChange={(checked) => setFormData({ ...formData, ativo: checked })}
                />
                <Label htmlFor="ativo">Ativo</Label>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                  {editingBairro ? 'Salvar' : 'Criar'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por cidade ou bairro..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
          {isSomeSelected && (
            <div className="flex gap-2 flex-wrap">
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => handleBulkActivate(true)}
                disabled={bulkUpdateMutation.isPending}
                className="text-green-600 border-green-600 hover:bg-green-50"
              >
                <Check className="mr-1 h-4 w-4" />
                Ativar ({selectedIds.size})
              </Button>
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => handleBulkActivate(false)}
                disabled={bulkUpdateMutation.isPending}
                className="text-orange-600 border-orange-600 hover:bg-orange-50"
              >
                <X className="mr-1 h-4 w-4" />
                Desativar ({selectedIds.size})
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button 
                    variant="outline" 
                    size="sm"
                    disabled={bulkDeleteMutation.isPending}
                    className="text-destructive border-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="mr-1 h-4 w-4" />
                    Deletar ({selectedIds.size})
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
                    <AlertDialogDescription>
                      Tem certeza que deseja deletar {selectedIds.size} bairro(s)? Esta ação não pode ser desfeita.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={handleBulkDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                      Deletar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}
        </div>
        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : filteredBairros.length === 0 ? (
          <div className="space-y-3">
            <p className="text-muted-foreground">
              {searchTerm ? 'Nenhum bairro encontrado.' : 'Nenhum bairro cadastrado.'}
            </p>
            {!searchTerm && (
              <Button
                type="button"
                variant="outline"
                onClick={() => importFromUsersMutation.mutate()}
                disabled={importFromUsersMutation.isPending}
                className="w-full sm:w-auto"
              >
                <Users className="mr-2 h-4 w-4" />
                Importar bairros dos usuários
              </Button>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[50px]">
                  <Checkbox
                    checked={isAllSelected}
                    onCheckedChange={toggleSelectAll}
                    aria-label="Selecionar todos"
                  />
                </TableHead>
                <TableHead>Cidade</TableHead>
                <TableHead>Bairro</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[100px]">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBairros.map((bairro) => (
                <TableRow key={bairro.id} className={selectedIds.has(bairro.id) ? 'bg-muted/50' : ''}>
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.has(bairro.id)}
                      onCheckedChange={() => toggleSelect(bairro.id)}
                      aria-label={`Selecionar ${bairro.nome}`}
                    />
                  </TableCell>
                  <TableCell className="text-muted-foreground">{bairro.cidade || 'Não informada'}</TableCell>
                  <TableCell className="font-medium">{bairro.nome}</TableCell>
                  <TableCell>
                    <span className={bairro.ativo ? 'text-green-600' : 'text-muted-foreground'}>
                      {bairro.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(bairro)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
                            <AlertDialogDescription>
                              Tem certeza que deseja deletar o bairro "{bairro.nome}"? Esta ação não pode ser desfeita.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction 
                              onClick={() => deleteMutation.mutate(bairro.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Deletar
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
