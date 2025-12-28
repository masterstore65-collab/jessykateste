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
import { Plus, Pencil, MapPin, Search } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';

type Bairro = Tables<'bairros'>;

export function BairrosTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingBairro, setEditingBairro] = useState<Bairro | null>(null);
  const [formData, setFormData] = useState({
    nome: '',
    ativo: true,
  });

  const { data: bairros, isLoading } = useQuery({
    queryKey: ['bairros'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bairros')
        .select('*')
        .order('nome');
      if (error) throw error;
      return data as Bairro[];
    },
  });

  const filteredBairros = useMemo(() => {
    if (!bairros) return [];
    if (!searchTerm) return bairros;
    const term = searchTerm.toLowerCase();
    return bairros.filter(b => b.nome.toLowerCase().includes(term));
  }, [bairros, searchTerm]);

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const { error } = await supabase.from('bairros').insert({
        nome: data.nome,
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
          nome: data.nome,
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

  const resetForm = () => {
    setFormData({ nome: '', ativo: true });
    setEditingBairro(null);
    setIsDialogOpen(false);
  };

  const handleEdit = (bairro: Bairro) => {
    setEditingBairro(bairro);
    setFormData({
      nome: bairro.nome,
      ativo: bairro.ativo,
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nome) {
      toast.error('Nome é obrigatório');
      return;
    }
    if (editingBairro) {
      updateMutation.mutate({ id: editingBairro.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <MapPin className="h-5 w-5" />
          Bairros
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
              <DialogTitle>{editingBairro ? 'Editar Bairro' : 'Novo Bairro'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="nome">Nome *</Label>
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
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar bairro..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : filteredBairros.length === 0 ? (
          <p className="text-muted-foreground">
            {searchTerm ? 'Nenhum bairro encontrado.' : 'Nenhum bairro cadastrado.'}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[80px]">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBairros.map((bairro) => (
                <TableRow key={bairro.id}>
                  <TableCell className="font-medium">{bairro.nome}</TableCell>
                  <TableCell>
                    <span className={bairro.ativo ? 'text-green-600' : 'text-muted-foreground'}>
                      {bairro.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => handleEdit(bairro)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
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
