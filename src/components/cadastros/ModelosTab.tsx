import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Plus, Pencil, Package, Search } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';

type Modelo = Tables<'modelos_avental'>;

export function ModelosTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingModelo, setEditingModelo] = useState<Modelo | null>(null);
  const [formData, setFormData] = useState({
    nome: '',
    descricao: '',
    gramatura: '',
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
        .order('nome')
        .order('gramatura');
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
      m.gramatura?.toString().includes(term)
    );
  }, [modelos, searchTerm]);

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const { error } = await supabase.from('modelos_avental').insert({
        nome: data.nome,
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['modelos'] });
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
          nome: data.nome,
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

  const resetForm = () => {
    setFormData({ 
      nome: '', 
      descricao: '', 
      gramatura: '',
      valor_costura: '', 
      valor_dobra: '', 
      valor_costura_encarregada: '',
      valor_dobra_encarregada: '',
      ativo: true 
    });
    setEditingModelo(null);
    setIsDialogOpen(false);
  };

  const handleEdit = (modelo: Modelo) => {
    setEditingModelo(modelo);
    setFormData({
      nome: modelo.nome,
      descricao: modelo.descricao || '',
      gramatura: modelo.gramatura?.toString() || '',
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
    if (!formData.nome) {
      toast.error('Nome é obrigatório');
      return;
    }
    if (editingModelo) {
      updateMutation.mutate({ id: editingModelo.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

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
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="nome">Nome *</Label>
                  <Input
                    id="nome"
                    value={formData.nome}
                    onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                    placeholder="Ex: Branco com manga"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="gramatura">Gramatura</Label>
                  <Input
                    id="gramatura"
                    type="number"
                    value={formData.gramatura}
                    onChange={(e) => setFormData({ ...formData, gramatura: e.target.value })}
                    placeholder="Ex: 20, 30, 40, 50"
                  />
                </div>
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
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar modelo por nome ou gramatura..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : filteredModelos.length === 0 ? (
          <p className="text-muted-foreground">
            {searchTerm ? 'Nenhum modelo encontrado.' : 'Nenhum modelo cadastrado.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Modelo</TableHead>
                  <TableHead className="text-center">Gram.</TableHead>
                  <TableHead className="text-right">Costura</TableHead>
                  <TableHead className="text-right">Dobra</TableHead>
                  <TableHead className="text-right">Cost. Enc.</TableHead>
                  <TableHead className="text-right">Dobra Enc.</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[60px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredModelos.map((modelo) => (
                  <TableRow key={modelo.id}>
                    <TableCell className="font-medium">{modelo.nome}</TableCell>
                    <TableCell className="text-center">{modelo.gramatura || '-'}</TableCell>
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
                      <span className={modelo.ativo ? 'text-green-600' : 'text-muted-foreground'}>
                        {modelo.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(modelo)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
