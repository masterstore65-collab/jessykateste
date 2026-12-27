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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Search, Layers } from 'lucide-react';
import { format } from 'date-fns';

interface Bobina {
  id: string;
  lote_bobina: string;
  material: string;
  cor: string;
  gramatura: number;
  metragem: number;
  peso_kg: number | null;
  fornecedor: string | null;
  data_entrada: string;
  observacoes: string | null;
  ativo: boolean;
}

export function BobinasTab() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Bobina | null>(null);
  const [formData, setFormData] = useState({
    lote_bobina: '',
    material: 'TNT',
    cor: 'Azul',
    gramatura: '40',
    metragem: '',
    peso_kg: '',
    fornecedor: '',
    data_entrada: format(new Date(), 'yyyy-MM-dd'),
    observacoes: '',
    ativo: true,
  });

  const { data: bobinas = [], isLoading } = useQuery({
    queryKey: ['bobinas-tecido'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('bobinas_tecido')
        .select('*')
        .order('data_entrada', { ascending: false })
        .order('lote_bobina');
      if (error) throw error;
      return data as Bobina[];
    },
  });

  const filtered = useMemo(() => {
    if (!searchTerm) return bobinas;
    const t = searchTerm.toLowerCase();
    return bobinas.filter(
      (b) =>
        b.lote_bobina.toLowerCase().includes(t) ||
        b.material.toLowerCase().includes(t) ||
        b.cor.toLowerCase().includes(t) ||
        (b.fornecedor || '').toLowerCase().includes(t)
    );
  }, [bobinas, searchTerm]);

  const resetForm = () => {
    setFormData({
      lote_bobina: '',
      material: 'TNT',
      cor: 'Azul',
      gramatura: '40',
      metragem: '',
      peso_kg: '',
      fornecedor: '',
      data_entrada: format(new Date(), 'yyyy-MM-dd'),
      observacoes: '',
      ativo: true,
    });
    setEditing(null);
    setIsDialogOpen(false);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        lote_bobina: formData.lote_bobina.trim().toUpperCase(),
        material: formData.material,
        cor: formData.cor.trim(),
        gramatura: parseInt(formData.gramatura) || 40,
        metragem: parseFloat(formData.metragem) || 0,
        peso_kg: parseFloat(formData.peso_kg) || 0,
        fornecedor: formData.fornecedor.trim() || null,
        data_entrada: formData.data_entrada,
        observacoes: formData.observacoes.trim() || null,
        ativo: formData.ativo,
      };
      if (editing) {
        const { error } = await (supabase as any).from('bobinas_tecido').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('bobinas_tecido').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bobinas-tecido'] });
      toast.success(editing ? 'Lote da bobina atualizado!' : 'Lote da bobina cadastrado!');
      resetForm();
    },
    onError: (err: any) => toast.error('Erro ao salvar bobina: ' + err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('bobinas_tecido').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bobinas-tecido'] });
      toast.success('Bobina removida!');
    },
    onError: () => toast.error('Erro ao remover bobina'),
  });

  const handleEdit = (b: Bobina) => {
    setEditing(b);
    setFormData({
      lote_bobina: b.lote_bobina,
      material: b.material,
      cor: b.cor,
      gramatura: String(b.gramatura),
      metragem: String(b.metragem || ''),
      peso_kg: String(b.peso_kg || ''),
      fornecedor: b.fornecedor || '',
      data_entrada: b.data_entrada,
      observacoes: b.observacoes || '',
      ativo: b.ativo,
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.lote_bobina.trim() || !formData.cor.trim()) {
      toast.error('Informe o Lote da Bobina e a Cor');
      return;
    }
    saveMutation.mutate();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Layers className="h-5 w-5" />
          Lotes de Bobinas (TNT / SMS)
        </CardTitle>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={resetForm}>
              <Plus className="mr-2 h-4 w-4" />
              Nova Bobina
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? 'Editar Lote da Bobina' : 'Cadastrar Lote da Bobina'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Lote da Bobina *</Label>
                  <Input
                    value={formData.lote_bobina}
                    onChange={(e) => setFormData({ ...formData, lote_bobina: e.target.value })}
                    placeholder="Ex: BOB-2026-01"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Data de Entrada *</Label>
                  <Input
                    type="date"
                    value={formData.data_entrada}
                    onChange={(e) => setFormData({ ...formData, data_entrada: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>Material</Label>
                  <Select value={formData.material} onValueChange={(v) => setFormData({ ...formData, material: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TNT">TNT</SelectItem>
                      <SelectItem value="SMS">SMS</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Cor *</Label>
                  <Input
                    value={formData.cor}
                    onChange={(e) => setFormData({ ...formData, cor: e.target.value })}
                    placeholder="Azul / Branco"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Gramatura (g)</Label>
                  <Input
                    type="number"
                    value={formData.gramatura}
                    onChange={(e) => setFormData({ ...formData, gramatura: e.target.value })}
                    placeholder="40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Metragem (m)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.metragem}
                    onChange={(e) => setFormData({ ...formData, metragem: e.target.value })}
                    placeholder="Ex: 500"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Peso (kg)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.peso_kg}
                    onChange={(e) => setFormData({ ...formData, peso_kg: e.target.value })}
                    placeholder="Ex: 28.5"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Fornecedor</Label>
                <Input
                  value={formData.fornecedor}
                  onChange={(e) => setFormData({ ...formData, fornecedor: e.target.value })}
                  placeholder="Nome do fornecedor (opcional)"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Observações</Label>
                <Input
                  value={formData.observacoes}
                  onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                  placeholder="Largura, lote fabricante..."
                />
              </div>

              <div className="flex items-center space-x-2">
                <Switch
                  checked={formData.ativo}
                  onCheckedChange={(checked) => setFormData({ ...formData, ativo: checked })}
                />
                <Label>Em uso / Ativa</Label>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>
                <Button type="submit" disabled={saveMutation.isPending}>
                  {editing ? 'Salvar' : 'Cadastrar'}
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
            placeholder="Buscar lote da bobina, cor, material ou fornecedor..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : filtered.length === 0 ? (
          <p className="text-muted-foreground">Nenhum lote de bobina cadastrado.</p>
        ) : (
          <div className="border rounded-md overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lote Bobina</TableHead>
                  <TableHead>Material / Cor</TableHead>
                  <TableHead>Gramatura</TableHead>
                  <TableHead className="text-right">Metragem</TableHead>
                  <TableHead className="text-right">Peso (kg)</TableHead>
                  <TableHead>Entrada</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[100px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-bold">{b.lote_bobina}</TableCell>
                    <TableCell>{b.material} • {b.cor}</TableCell>
                    <TableCell>{b.gramatura}g</TableCell>
                    <TableCell className="text-right">{Number(b.metragem || 0).toLocaleString('pt-BR')} m</TableCell>
                    <TableCell className="text-right">{Number(b.peso_kg || 0).toLocaleString('pt-BR')} kg</TableCell>
                    <TableCell>{b.data_entrada}</TableCell>
                    <TableCell>
                      <span className={b.ativo ? 'text-green-600 font-medium' : 'text-muted-foreground'}>
                        {b.ativo ? 'Ativa' : 'Encerrada'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(b)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => deleteMutation.mutate(b.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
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
