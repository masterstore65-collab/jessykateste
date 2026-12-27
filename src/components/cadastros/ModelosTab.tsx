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
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { toast } from 'sonner';
import { Plus, Pencil, Package, Search, Check, X, Trash2, ChevronDown, ChevronRight } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';

type Modelo = Tables<'modelos_avental'>;

export function ModelosTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expandedGroups, setExpandedGroups] = useState<Set<number>>(new Set([0, 20, 30, 40, 50]));
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingModelo, setEditingModelo] = useState<Modelo | null>(null);
  const [formData, setFormData] = useState({
    nome: '',
    cor: '',
    tamanho: '',
    tipo_manga: 'com_manga',
    gramatura: '',
    peso_gramas: '',
    pecas_por_fardo: '240',
    descricao: '',
    valor_costura: '',
    valor_dobra: '',
    valor_costura_encarregada: '',
    valor_dobra_encarregada: '',
    ativo: true,
  });

  const { data: modelos, isLoading } = useQuery({
    queryKey: ['modelos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('modelos_avental')
        .select('*')
        .order('gramatura')
        .order('nome');
      if (error) throw error;
      return data as Modelo[];
    },
  });

  const filteredModelos = useMemo(() => {
    if (!modelos) return [];
    if (!searchTerm) return modelos;
    const term = searchTerm.toLowerCase();
    return modelos.filter(m => 
      m.nome.toLowerCase().includes(term) || 
      (m.cor || '').toLowerCase().includes(term) ||
      (m.tamanho || '').toLowerCase().includes(term) ||
      (m.descricao || '').toLowerCase().includes(term) ||
      m.gramatura?.toString().includes(term)
    );
  }, [modelos, searchTerm]);

  // Agrupar por gramatura
  const groupedModelos = useMemo(() => {
    const groups = new Map<number, Modelo[]>();
    filteredModelos.forEach(modelo => {
      const gram = modelo.gramatura || 0;
      if (!groups.has(gram)) {
        groups.set(gram, []);
      }
      groups.get(gram)!.push(modelo);
    });
    // Ordenar cada grupo: Ativos primeiro, Desativados lá pro final
    groups.forEach((arr, key) => {
      groups.set(
        key,
        arr.sort((a, b) => {
          if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
          return a.nome.localeCompare(b.nome, 'pt-BR');
        })
      );
    });
    // Ordenar os grupos: grupos com modelos ativos primeiro; depois por gramatura
    return Array.from(groups.entries()).sort((a, b) => {
      const hasActiveA = a[1].some((m) => m.ativo);
      const hasActiveB = b[1].some((m) => m.ativo);
      if (hasActiveA !== hasActiveB) return hasActiveA ? -1 : 1;
      return a[0] - b[0];
    });
  }, [filteredModelos]);

  const toggleGroup = (gramatura: number) => {
    const newExpanded = new Set(expandedGroups);
    if (newExpanded.has(gramatura)) {
      newExpanded.delete(gramatura);
    } else {
      newExpanded.add(gramatura);
    }
    setExpandedGroups(newExpanded);
  };

  const expandAll = () => {
    setExpandedGroups(new Set(groupedModelos.map(([gram]) => gram)));
  };

  const collapseAll = () => {
    setExpandedGroups(new Set());
  };

  const buildAutoName = (data: typeof formData) => {
    if (data.nome.trim()) return data.nome.trim();
    const parts = [
      'Avental',
      data.cor.trim(),
      data.tamanho.trim(),
      data.tipo_manga === 'sem_manga' ? 'Sem Manga' : 'Com Manga',
    ].filter(Boolean);
    return parts.join(' ');
  };

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const { error } = await supabase.from('modelos_avental').insert({
        nome: buildAutoName(data),
        cor: data.cor.trim() || null,
        tamanho: data.tamanho.trim() || null,
        tipo_manga: data.tipo_manga || 'com_manga',
        peso_gramas: data.peso_gramas ? parseFloat(data.peso_gramas) : null,
        pecas_por_fardo: data.pecas_por_fardo ? parseInt(data.pecas_por_fardo) : 240,
        descricao: data.descricao || null,
        gramatura: data.gramatura ? parseInt(data.gramatura) : null,
        valor_costura: parseFloat(data.valor_costura) || 0,
        valor_dobra: parseFloat(data.valor_dobra) || 0,
        valor_costura_encarregada: parseFloat(data.valor_costura_encarregada) || 0,
        valor_dobra_encarregada: parseFloat(data.valor_dobra_encarregada) || 0,
        ativo: data.ativo,
      });
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['modelos'] });
      const gram = vars.gramatura ? parseInt(vars.gramatura) : 0;
      setExpandedGroups(prev => new Set(prev).add(gram));
      toast.success('Modelo criado com sucesso!');
      resetForm();
    },
    onError: () => toast.error('Erro ao criar modelo'),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: typeof formData }) => {
      const { error } = await supabase
        .from('modelos_avental')
        .update({
          nome: buildAutoName(data),
          cor: data.cor.trim() || null,
          tamanho: data.tamanho.trim() || null,
          tipo_manga: data.tipo_manga || 'com_manga',
          peso_gramas: data.peso_gramas ? parseFloat(data.peso_gramas) : null,
          pecas_por_fardo: data.pecas_por_fardo ? parseInt(data.pecas_por_fardo) : 240,
          descricao: data.descricao || null,
          gramatura: data.gramatura ? parseInt(data.gramatura) : null,
          valor_costura: parseFloat(data.valor_costura) || 0,
          valor_dobra: parseFloat(data.valor_dobra) || 0,
          valor_costura_encarregada: parseFloat(data.valor_costura_encarregada) || 0,
          valor_dobra_encarregada: parseFloat(data.valor_dobra_encarregada) || 0,
          ativo: data.ativo,
        })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['modelos'] });
      toast.success('Modelo atualizado!');
      resetForm();
    },
    onError: () => toast.error('Erro ao atualizar modelo'),
  });

  const bulkUpdateMutation = useMutation({
    mutationFn: async ({ ids, ativo }: { ids: string[]; ativo: boolean }) => {
      const { error } = await supabase
        .from('modelos_avental')
        .update({ ativo })
        .in('id', ids);
      if (error) throw error;
    },
    onSuccess: (_, { ativo }) => {
      queryClient.invalidateQueries({ queryKey: ['modelos'] });
      toast.success(`${selectedIds.size} modelo(s) ${ativo ? 'ativado(s)' : 'desativado(s)'}!`);
      setSelectedIds(new Set());
    },
    onError: () => toast.error('Erro ao atualizar modelos'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('modelos_avental')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['modelos'] });
      toast.success('Modelo deletado!');
    },
    onError: () => toast.error('Erro ao deletar modelo. Pode haver produção vinculada.'),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from('modelos_avental')
        .delete()
        .in('id', ids);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['modelos'] });
      toast.success(`${selectedIds.size} modelo(s) deletado(s)!`);
      setSelectedIds(new Set());
    },
    onError: () => toast.error('Erro ao deletar modelos. Pode haver produção vinculada.'),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase
        .from('modelos_avental')
        .update({ ativo })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['modelos'] });
      queryClient.invalidateQueries({ queryKey: ['modelos-avental'] });
      toast.success(vars.ativo ? 'Avental ativado para as costureiras!' : 'Avental desativado para as costureiras.');
    },
    onError: () => toast.error('Erro ao alterar status do avental'),
  });

  const resetForm = () => {
    setFormData({
      nome: '',
      cor: '',
      tamanho: '',
      tipo_manga: 'com_manga',
      gramatura: '',
      peso_gramas: '',
      pecas_por_fardo: '240',
      descricao: '',
      valor_costura: '',
      valor_dobra: '',
      valor_costura_encarregada: '',
      valor_dobra_encarregada: '',
      ativo: true,
    });
    setEditingModelo(null);
    setIsDialogOpen(false);
  };

  const handleEdit = (modelo: Modelo) => {
    setEditingModelo(modelo);
    setFormData({
      nome: modelo.nome,
      cor: modelo.cor || '',
      tamanho: modelo.tamanho || '',
      tipo_manga: modelo.tipo_manga || 'com_manga',
      gramatura: modelo.gramatura?.toString() || '',
      peso_gramas: modelo.peso_gramas?.toString() || '',
      pecas_por_fardo: (modelo as any).pecas_por_fardo?.toString() || '240',
      descricao: modelo.descricao || '',
      valor_costura: modelo.valor_costura.toString(),
      valor_dobra: modelo.valor_dobra.toString(),
      valor_costura_encarregada: modelo.valor_costura_encarregada.toString(),
      valor_dobra_encarregada: modelo.valor_dobra_encarregada.toString(),
      ativo: modelo.ativo,
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nome.trim() && !formData.cor.trim() && !formData.tamanho.trim()) {
      toast.error('Informe ao menos o Nome ou Cor/Tamanho do avental');
      return;
    }
    if (editingModelo) {
      updateMutation.mutate({ id: editingModelo.id, data: formData });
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
    if (selectedIds.size === filteredModelos.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredModelos.map(m => m.id)));
    }
  };

  const handleBulkActivate = (ativo: boolean) => {
    if (selectedIds.size === 0) {
      toast.error('Selecione pelo menos um modelo');
      return;
    }
    bulkUpdateMutation.mutate({ ids: Array.from(selectedIds), ativo });
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) {
      toast.error('Selecione pelo menos um modelo');
      return;
    }
    bulkDeleteMutation.mutate(Array.from(selectedIds));
  };

  const isAllSelected = filteredModelos.length > 0 && selectedIds.size === filteredModelos.length;
  const isSomeSelected = selectedIds.size > 0;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Package className="h-5 w-5" />
          Modelos de Avental
        </CardTitle>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => resetForm()}>
              <Plus className="mr-2 h-4 w-4" />
              Novo Modelo
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingModelo ? 'Editar Modelo' : 'Novo Modelo'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cor">Cor *</Label>
                  <Input
                    id="cor"
                    value={formData.cor}
                    onChange={(e) => setFormData({ ...formData, cor: e.target.value })}
                    placeholder="Ex: Branco, Azul, Verde, Rosa"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tamanho">Tamanho / Comprimento *</Label>
                  <Input
                    id="tamanho"
                    value={formData.tamanho}
                    onChange={(e) => setFormData({ ...formData, tamanho: e.target.value })}
                    placeholder="Ex: 1,10m, 1,20m, 1,40m, G"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="tipo_manga">Manga</Label>
                  <select
                    id="tipo_manga"
                    value={formData.tipo_manga}
                    onChange={(e) => setFormData({ ...formData, tipo_manga: e.target.value })}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="com_manga">Com Manga</option>
                    <option value="sem_manga">Sem Manga</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gramatura">Gramatura (g/m²)</Label>
                  <Input
                    id="gramatura"
                    type="number"
                    value={formData.gramatura}
                    onChange={(e) => setFormData({ ...formData, gramatura: e.target.value })}
                    placeholder="Ex: 20, 30, 40, 50"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="peso_gramas">Peso (g)</Label>
                  <Input
                    id="peso_gramas"
                    type="number"
                    step="0.1"
                    value={formData.peso_gramas}
                    onChange={(e) => setFormData({ ...formData, peso_gramas: e.target.value })}
                    placeholder="Ex: 55"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pecas_por_fardo">Pçs / Fardo *</Label>
                  <Input
                    id="pecas_por_fardo"
                    type="number"
                    min="1"
                    value={formData.pecas_por_fardo}
                    onChange={(e) => setFormData({ ...formData, pecas_por_fardo: e.target.value })}
                    placeholder="Ex: 240"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="nome">Nome de Exibição (opcional — gera automático se vazio)</Label>
                <Input
                  id="nome"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  placeholder="Ex: Avental Branco 1,10m Com Manga"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="descricao">Descrição</Label>
                <Input
                  id="descricao"
                  value={formData.descricao}
                  onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                  placeholder="Descrição"
                />
              </div>
              
              <div className="border-t pt-4">
                <p className="text-sm font-medium mb-3">Valores para Colaboradores</p>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="valor_costura">Costura (R$)</Label>
                    <Input
                      id="valor_costura"
                      type="number"
                      step="0.01"
                      value={formData.valor_costura}
                      onChange={(e) => setFormData({ ...formData, valor_costura: e.target.value })}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="valor_dobra">Dobra (R$)</Label>
                    <Input
                      id="valor_dobra"
                      type="number"
                      step="0.01"
                      value={formData.valor_dobra}
                      onChange={(e) => setFormData({ ...formData, valor_dobra: e.target.value })}
                      placeholder="0.00"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t pt-4">
                <p className="text-sm font-medium mb-3">Valores para Encarregadas</p>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="valor_costura_encarregada">Costura (R$)</Label>
                    <Input
                      id="valor_costura_encarregada"
                      type="number"
                      step="0.01"
                      value={formData.valor_costura_encarregada}
                      onChange={(e) => setFormData({ ...formData, valor_costura_encarregada: e.target.value })}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="valor_dobra_encarregada">Dobra (R$)</Label>
                    <Input
                      id="valor_dobra_encarregada"
                      type="number"
                      step="0.01"
                      value={formData.valor_dobra_encarregada}
                      onChange={(e) => setFormData({ ...formData, valor_dobra_encarregada: e.target.value })}
                      placeholder="0.00"
                    />
                  </div>
                </div>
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
                  {editingModelo ? 'Salvar' : 'Criar'}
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
              placeholder="Buscar modelo por nome ou gramatura..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={expandAll}>
              Expandir Todos
            </Button>
            <Button variant="outline" size="sm" onClick={collapseAll}>
              Minimizar Todos
            </Button>
          </div>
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
                    Tem certeza que deseja deletar {selectedIds.size} modelo(s)? Esta ação não pode ser desfeita.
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

        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : groupedModelos.length === 0 ? (
          <p className="text-muted-foreground">
            {searchTerm ? 'Nenhum modelo encontrado.' : 'Nenhum modelo cadastrado.'}
          </p>
        ) : (
          <div className="space-y-2">
            {groupedModelos.map(([gramatura, modelosGrupo]) => {
              const isExpanded = expandedGroups.has(gramatura);
              const groupSelectedCount = modelosGrupo.filter(m => selectedIds.has(m.id)).length;
              const isAllGroupSelected = groupSelectedCount === modelosGrupo.length;
              
              const toggleGroupSelection = () => {
                const newSelected = new Set(selectedIds);
                if (isAllGroupSelected) {
                  modelosGrupo.forEach(m => newSelected.delete(m.id));
                } else {
                  modelosGrupo.forEach(m => newSelected.add(m.id));
                }
                setSelectedIds(newSelected);
              };

              return (
                <Collapsible key={gramatura} open={isExpanded} onOpenChange={() => toggleGroup(gramatura)}>
                  <div className="rounded-lg border bg-card">
                    <CollapsibleTrigger asChild>
                      <div className="flex items-center justify-between p-3 cursor-pointer hover:bg-muted/50 transition-colors">
                        <div className="flex items-center gap-3">
                          <Checkbox
                            checked={isAllGroupSelected}
                            onCheckedChange={() => toggleGroupSelection()}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Selecionar todos gramatura ${gramatura}`}
                          />
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          )}
                          <span className="font-medium">
                            Gramatura {gramatura || 'Sem gramatura'}
                          </span>
                          <span className="text-sm text-muted-foreground">
                            ({modelosGrupo.length} modelo{modelosGrupo.length !== 1 ? 's' : ''})
                          </span>
                        </div>
                        {groupSelectedCount > 0 && (
                          <span className="text-sm text-primary">
                            {groupSelectedCount} selecionado{groupSelectedCount !== 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="border-t overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-[50px]"></TableHead>
                              <TableHead>Modelo</TableHead>
                              <TableHead>Cor</TableHead>
                              <TableHead>Tamanho</TableHead>
                              <TableHead className="text-right">Pçs/Fardo</TableHead>
                              <TableHead className="text-right">Peso</TableHead>
                              <TableHead className="text-right">Costura</TableHead>
                              <TableHead className="text-right">Dobra</TableHead>
                              <TableHead className="text-right">Cost. Enc.</TableHead>
                              <TableHead className="text-right">Dobra Enc.</TableHead>
                              <TableHead>Visível Costureiras</TableHead>
                              <TableHead className="w-[100px]"></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {modelosGrupo.map((modelo) => (
                              <TableRow
                                key={modelo.id}
                                className={`${selectedIds.has(modelo.id) ? 'bg-muted/50' : ''} ${!modelo.ativo ? 'opacity-55 bg-muted/20' : ''}`}
                              >
                                <TableCell>
                                  <Checkbox
                                    checked={selectedIds.has(modelo.id)}
                                    onCheckedChange={() => toggleSelect(modelo.id)}
                                    aria-label={`Selecionar ${modelo.nome}`}
                                  />
                                </TableCell>
                                <TableCell className="font-medium">{modelo.nome}</TableCell>
                                <TableCell>{modelo.cor || '-'}</TableCell>
                                <TableCell>{modelo.tamanho || '-'}</TableCell>
                                <TableCell className="text-right font-semibold">{(modelo as any).pecas_por_fardo || 240}</TableCell>
                                <TableCell className="text-right">{modelo.peso_gramas ? `${modelo.peso_gramas}g` : '-'}</TableCell>
                                <TableCell className="text-right">
                                  R$ {Number(modelo.valor_costura).toFixed(2)}
                                </TableCell>
                                <TableCell className="text-right">
                                  R$ {Number(modelo.valor_dobra).toFixed(2)}
                                </TableCell>
                                <TableCell className="text-right">
                                  R$ {Number(modelo.valor_costura_encarregada).toFixed(2)}
                                </TableCell>
                                <TableCell className="text-right">
                                  R$ {Number(modelo.valor_dobra_encarregada).toFixed(2)}
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2">
                                    <Switch
                                      checked={modelo.ativo}
                                      onCheckedChange={(checked) => toggleActiveMutation.mutate({ id: modelo.id, ativo: checked })}
                                    />
                                    <span className={`text-xs font-medium ${modelo.ativo ? 'text-green-600' : 'text-muted-foreground'}`}>
                                      {modelo.ativo ? 'Ativo' : 'Desativado'}
                                    </span>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <div className="flex gap-1">
                                    <Button variant="ghost" size="icon" onClick={() => handleEdit(modelo)}>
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
                                            Tem certeza que deseja deletar o modelo "{modelo.nome} - G{modelo.gramatura}"? Esta ação não pode ser desfeita.
                                          </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                          <AlertDialogAction 
                                            onClick={() => deleteMutation.mutate(modelo.id)}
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
                      </div>
                    </CollapsibleContent>
                  </div>
                </Collapsible>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
